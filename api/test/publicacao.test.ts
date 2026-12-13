// Publicar e emitir o registro (RF-018, RF-019, RF-022; FL-009): a transação única, a sequência do ano sem
// buraco nem repetição (inclusive com 10 publicações ao mesmo tempo), as travas do banco no registro, a lista do
// início, a publicação aberta a todos e o arquivo de metadados do depósito.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { sql } from 'kysely'
import { SUFIXO_REGISTRO } from '@poc/compartilhado/publicacoes.ts'
import { emTransacao } from '../src/banco.ts'
import { publicar } from '../src/publicacao/publicar.ts'
import { adminLogado, bancoDeTeste, bancoDono, pedidoDe, pessoaLogada, revistaDeTeste, servidorDeTeste } from './ajudantes.ts'
import { manuscritoEnviado } from './manuscrito-de-teste.ts'
import { ajudantesDeRevisao, type Cenario } from './revisao-de-teste.ts'

const banco = bancoDeTeste()
const dono = bancoDono()
let app: FastifyInstance
let admin: Awaited<ReturnType<typeof adminLogado>>
let pedir: ReturnType<typeof pedidoDe>

beforeAll(async () => {
  app = await servidorDeTeste(banco)
  await app.ready()
  admin = await adminLogado(app, banco)
  pedir = pedidoDe(app)
})

afterAll(async () => {
  await app.close()
  await banco.destroy()
  await dono.destroy()
})

const { mensagens, etapaDe, avisosDe, cenario, aceitar, entregue } = ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir }))

type Publicada = { registro: string; sufixo: string; titulo: string; autores: { nome: string; afiliacao: string | null; orcid: string | null }[]; secoes: unknown[] | null; endereco: string; versoes: unknown[] }

// Um revisor entrega e o editor aceita: o manuscrito fica pronto para publicar.
async function aceito() {
  const c = await cenario()
  await aceitar(c, c.r1)
  await entregue(c, c.r1)
  expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'aceitar', mensagem: 'Aceito.' })).statusCode).toBe(200)
  return c
}

const publicarPela = (c: Cenario, cookie = c.editor.cookie) => pedir(cookie, 'POST', `/api/manuscritos/${c.id}/publicar`)
const numeroDe = (sufixo: string) => Number(sufixo.slice(5))
const ultimoDoAno = async (ano: number) => (await dono.selectFrom('contador_registro').select('ultimo').where('ano', '=', ano).executeTakeFirst())?.ultimo ?? 0
// Outros arquivos de teste publicam ao mesmo tempo no mesmo banco e no mesmo ano, então o contador pode andar entre
// duas leituras. O que não pode acontecer é buraco ou repetição: numa só leitura (uma consulta, um retrato do banco),
// cada número de 1 até o último do contador tem exatamente um registro. Contador e registro andam na mesma transação.
async function sequenciaSemBuraco(ano: number) {
  const { rows } = await sql<{ ultimo: number; total: number; distintos: number; maior: number }>`
    SELECT coalesce((SELECT ultimo FROM contador_registro WHERE ano = ${ano}), 0) AS ultimo,
           (SELECT count(*)::int FROM registros WHERE ano = ${ano}) AS total,
           (SELECT count(DISTINCT numero)::int FROM registros WHERE ano = ${ano}) AS distintos,
           (SELECT coalesce(max(numero), 0) FROM registros WHERE ano = ${ano}) AS maior`.execute(dono)
  const s = rows[0]
  if (!s) throw new Error('consulta da sequência não devolveu linha')
  expect({ total: s.total, distintos: s.distintos, maior: s.maior }).toEqual({ total: s.ultimo, distintos: s.ultimo, maior: s.ultimo })
  return s.ultimo
}
const anoAtual = () => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(new Date()))

describe('publicar (RF-018, RF-019)', () => {
  it('emite o registro, cria a publicação com a versão aceita, muda a etapa e avisa os autores', async () => {
    const c = await aceito()
    const r = await publicarPela(c)
    expect(r.statusCode).toBe(201)
    const p = r.json() as Publicada
    expect(p.registro).toMatch(/^REQ\/\d{4}\.\d{5}$/)
    expect(p.sufixo).toMatch(SUFIXO_REGISTRO)
    expect(p.registro.slice(4, 8)).toBe(String(anoAtual()))
    expect(p.titulo).toBe('Adsorção fictícia de H2S em zeólita NaY')
    expect(p.autores.map((a) => a.afiliacao)).toEqual(['Universidade Fictícia', 'Instituto Fictício'])
    expect(p.secoes).toHaveLength(6)
    expect(p.versoes).toHaveLength(1)
    expect(p.endereco).toBe(`https://app.teste/REQ/${p.sufixo}`)
    expect(await etapaDe(c.id)).toBe('publicado')

    const autor = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string }[]; registro: string | null }
    expect(autor.eventos.map((e) => e.tipo)).toContain('publicado')
    expect(autor.registro).toBe(p.sufixo)
    const avisos = await avisosDe(c.autor.id)
    expect(avisos.at(-1)).toEqual({ tipo: 'publicado', texto: `'Adsorção fictícia de H2S em zeólita NaY' foi publicado com o registro ${p.registro}.`, link: `/REQ/${p.sufixo}` })
  })

  it('duas publicações seguidas recebem sufixos sequenciais e diferentes', async () => {
    const a = (await publicarPela(await aceito())).json() as Publicada
    const b = (await publicarPela(await aceito())).json() as Publicada
    expect(b.sufixo).not.toBe(a.sufixo)
    // Seguido de a vem b ou alguma publicação de outro teste no meio; buraco e repetição, nunca.
    expect(numeroDe(b.sufixo)).toBeGreaterThan(numeroDe(a.sufixo))
    expect(await sequenciaSemBuraco(anoAtual())).toBeGreaterThanOrEqual(numeroDe(b.sufixo))
  })

  it('só publica manuscrito aceito, uma vez só, e a recusa não gasta número', async () => {
    const c = await cenario()
    const r = await publicarPela(c)
    expect(r.statusCode).toBe(409)
    expect(mensagens(r)).toEqual(['Só um manuscrito aceito pode ser publicado.'])
    // Número gasto sem registro seria buraco na sequência.
    await sequenciaSemBuraco(anoAtual())
    expect(await dono.selectFrom('publicacoes').select('id').where('manuscrito_id', '=', c.id).execute()).toEqual([])

    const aceitoAgora = await aceito()
    expect((await publicarPela(aceitoAgora)).statusCode).toBe(201)
    expect((await publicarPela(aceitoAgora)).statusCode).toBe(409)
  })

  it('falha no meio da transação não deixa registro, publicação nem buraco na sequência', async () => {
    const c = await aceito()
    const antes = await ultimoDoAno(anoAtual())
    const usuario = { id: c.editor.id, nome: 'Editor', email: c.editor.email, papel: 'membro' as const, segundoFatorAtivo: true }
    const falha = emTransacao(banco, c.editor.id, async (trx) => {
      await publicar(trx, usuario, c.id)
      throw new Error('falha simulada depois de emitir')
    })
    await expect(falha).rejects.toThrow('falha simulada')
    expect(await sequenciaSemBuraco(anoAtual())).toBeGreaterThanOrEqual(antes)
    expect(await etapaDe(c.id)).toBe('aceito')
    expect(await dono.selectFrom('publicacoes').select('id').where('manuscrito_id', '=', c.id).execute()).toEqual([])

    const p = (await publicarPela(c)).json() as Publicada
    expect(numeroDe(p.sufixo)).toBeGreaterThan(antes)
    await sequenciaSemBuraco(anoAtual())
  })

  it('recusa publicar quando falta campo do depósito e só avisa da falta de ORCID', async () => {
    const c = await aceito()
    // Versão aceita sem afiliação de um autor: só dá para montar direto no banco, porque o envio já exige afiliação.
    const v = await dono.selectFrom('versoes').selectAll().where('manuscrito_id', '=', c.id).executeTakeFirstOrThrow()
    const autores = [{ nome: 'Ana Autora Fictícia', afiliacao: null, orcid: null, correspondente: true }]
    const { titulo, resumo, palavras_chave, licenca, resumo_simples, hash_sha256, enviada_por } = v
    await dono.insertInto('versoes').values({ manuscrito_id: c.id, numero: 2, secoes: JSON.stringify(v.secoes), titulo, resumo, palavras_chave, licenca, resumo_simples, hash_sha256, enviada_por, autores: JSON.stringify(autores), resumo_mudancas: 'Versão fictícia sem afiliação.' }).execute()
    await dono.updateTable('manuscritos').set({ versao_atual: 2 }).where('id', '=', c.id).execute()
    const antes = await ultimoDoAno(anoAtual())
    const r = await publicarPela(c)
    expect(r.statusCode).toBe(400)
    expect(mensagens(r)).toEqual(['Para publicar, falta: afiliação de Ana Autora Fictícia.'])
    expect(await sequenciaSemBuraco(anoAtual())).toBeGreaterThanOrEqual(antes)
    expect(await dono.selectFrom('publicacoes').select('id').where('manuscrito_id', '=', c.id).execute()).toEqual([])
  })

  it('só o editor da revista com segundo fator publica; autor, revisor e quem é de fora não', async () => {
    const c = await aceito()
    const sem2fa = await pessoaLogada(app, banco, false)
    await dono.insertInto('editores_revista').values({ revista_id: c.revista.id, usuario_id: sem2fa.id, adicionado_por: admin.id }).execute()
    const fora = await pessoaLogada(app, banco)
    expect((await publicarPela(c, c.autor.cookie)).statusCode).toBe(404)
    expect((await publicarPela(c, c.r1.cookie)).statusCode).toBe(404)
    expect((await publicarPela(c, fora.cookie)).statusCode).toBe(404)
    expect((await publicarPela(c, admin.cookie)).statusCode).toBe(404)
    expect((await publicarPela(c, sem2fa.cookie)).statusCode).toBe(403)
    expect((await publicarPela(c, '')).statusCode).toBe(401)
    expect(await etapaDe(c.id)).toBe('aceito')
  })

  it('o editor que também é autor do manuscrito não publica o próprio artigo', async () => {
    const c = await aceito()
    await dono.insertInto('editores_revista').values({ revista_id: c.revista.id, usuario_id: c.autor.id, adicionado_por: admin.id }).execute()
    expect((await publicarPela(c, c.autor.cookie)).statusCode).toBe(404)
  })
})

describe('registro permanente (RF-018, RNF-005, RNF-006)', () => {
  it('o banco recusa apagar ou mudar o registro e trocá-lo de publicação', async () => {
    const a = (await publicarPela(await aceito())).json() as Publicada
    const b = (await publicarPela(await aceito())).json() as Publicada
    const registroDe = async (sufixo: string) => (await dono.selectFrom('registros').select('id').where('sufixo', '=', sufixo).executeTakeFirstOrThrow()).id
    const idA = await registroDe(a.sufixo)
    const idB = await registroDe(b.sufixo)
    await expect(sql`UPDATE registros SET numero = 99999 WHERE id = ${idA}`.execute(banco)).rejects.toThrow()
    await expect(sql`DELETE FROM registros WHERE id = ${idA}`.execute(banco)).rejects.toThrow()
    await expect(sql`UPDATE publicacoes SET registro_id = ${idB} WHERE registro_id = ${idA}`.execute(banco)).rejects.toThrow()
    await expect(sql`DELETE FROM publicacoes WHERE registro_id = ${idA}`.execute(banco)).rejects.toThrow()
    // Nem o dono do banco consegue: os gatilhos valem para todos.
    await expect(sql`DELETE FROM registros WHERE id = ${idA}`.execute(dono)).rejects.toThrow()
    await expect(sql`UPDATE publicacoes SET registro_id = ${idB} WHERE registro_id = ${idA}`.execute(dono)).rejects.toThrow()
  })
})

describe('10 publicações ao mesmo tempo (TRD §9)', () => {
  it('cada uma recebe um número, sem pular nem repetir', async () => {
    const editor = await pessoaLogada(app, banco)
    const autor = await pessoaLogada(app, banco, false)
    const revista = await revistaDeTeste(app, admin.cookie, [editor.id])
    const ids: string[] = []
    for (let i = 0; i < 10; i++) ids.push(await manuscritoEnviado(pedir, autor.cookie, revista.sigla))
    await dono.updateTable('manuscritos').set({ etapa: 'aceito' }).where('id', 'in', ids).execute()

    const respostas = await Promise.all(ids.map((id) => pedir(editor.cookie, 'POST', `/api/manuscritos/${id}/publicar`)))
    expect(respostas.map((r) => r.statusCode)).toEqual(Array(10).fill(201))
    const numeros = respostas.map((r) => numeroDe((r.json() as Publicada).sufixo))
    expect(new Set(numeros).size).toBe(10)

    // A sequência inteira do ano continua 1, 2, 3, … sem buraco, e o contador termina no último número.
    expect(Math.max(...numeros)).toBeLessThanOrEqual(await sequenciaSemBuraco(anoAtual()))
  })
})

describe('lista do início e publicação aberta (RF-018, RF-020)', () => {
  it('a lista é de quem tem conta e traz a publicação com o registro, da mais nova para a mais antiga', async () => {
    const a = (await publicarPela(await aceito())).json() as Publicada
    const b = (await publicarPela(await aceito())).json() as Publicada
    const membro = await pessoaLogada(app, banco, false)
    expect((await pedir('', 'GET', '/api/publicacoes')).statusCode).toBe(401)
    const r = await pedir(membro.cookie, 'GET', '/api/publicacoes')
    expect(r.statusCode).toBe(200)
    const lista = r.json() as { itens: { registro: string; revista: { sigla: string } }[]; proxima: number | null }
    const posicao = (registro: string) => lista.itens.findIndex((p) => p.registro === registro)
    expect(posicao(b.registro)).toBeGreaterThanOrEqual(0)
    expect(posicao(b.registro)).toBeLessThan(posicao(a.registro))
    const segunda = (await pedir(membro.cookie, 'GET', '/api/publicacoes?pagina=2')).json() as { itens: unknown[] }
    expect(Array.isArray(segunda.itens)).toBe(true)
  })

  it('a publicação abre sem conta pelo sufixo do registro, e um registro inexistente não', async () => {
    const p = (await publicarPela(await aceito())).json() as Publicada
    const r = await app.inject({ method: 'GET', url: `/api/publicacoes/${p.sufixo}` })
    expect(r.statusCode).toBe(200)
    expect((r.json() as Publicada).registro).toBe(p.registro)
    expect(r.body).not.toMatch(/Rita Revisora|Rui Revisor|@exemplo\.test/)
    expect((await app.inject({ method: 'GET', url: '/api/publicacoes/2026.99999' })).statusCode).toBe(404)
    expect((await app.inject({ method: 'GET', url: '/api/publicacoes/abc' })).statusCode).toBe(400)
  })
})

describe('metadados para depósito (RF-022)', () => {
  it('o editor baixa todas as publicações da revista com os campos do RF-019', async () => {
    const c = await aceito()
    const p = (await publicarPela(c)).json() as Publicada
    const r = await pedir(c.editor.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metadados`)
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-disposition']).toBe(`attachment; filename="metadados-${c.revista.sigla}.json"`)
    const lista = r.json() as Record<string, unknown>[]
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({
      registro: p.registro,
      sufixo: p.sufixo,
      doi: null,
      titulo: 'Adsorção fictícia de H2S em zeólita NaY',
      autores: [
        { nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '0000-0002-1825-0097' },
        { nome: 'Beto Coautor Fictício', afiliacao: 'Instituto Fictício', orcid: null },
      ],
      revista: 'Revista Fictícia de Testes',
      licenca: 'CC-BY-4.0',
      resumo: 'Resumo fictício do trabalho.',
      versao: 1,
      endereco: p.endereco,
    })
    expect(lista[0]?.dataPublicacao).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('traz as 3 publicações quando a revista tem 3, e só editores da revista baixam', async () => {
    const editor = await pessoaLogada(app, banco)
    const autor = await pessoaLogada(app, banco, false)
    const revista = await revistaDeTeste(app, admin.cookie, [editor.id])
    const caminho = `/api/revistas/${revista.sigla}/metadados`
    expect((await pedir(editor.cookie, 'GET', caminho)).json()).toEqual([])
    const ids = [await manuscritoEnviado(pedir, autor.cookie, revista.sigla), await manuscritoEnviado(pedir, autor.cookie, revista.sigla), await manuscritoEnviado(pedir, autor.cookie, revista.sigla)]
    await dono.updateTable('manuscritos').set({ etapa: 'aceito' }).where('id', 'in', ids).execute()
    for (const id of ids) expect((await pedir(editor.cookie, 'POST', `/api/manuscritos/${id}/publicar`)).statusCode).toBe(201)
    const lista = (await pedir(editor.cookie, 'GET', caminho)).json() as { registro: string }[]
    expect(lista).toHaveLength(3)
    expect(lista.map((m) => m.registro)).toEqual([...lista.map((m) => m.registro)].sort())
    expect((await pedir(autor.cookie, 'GET', caminho)).statusCode).toBe(404)
    expect((await pedir(admin.cookie, 'GET', caminho)).statusCode).toBe(404)
    expect((await pedir('', 'GET', caminho)).statusCode).toBe(401)
  })
})
