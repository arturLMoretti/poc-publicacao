// Submeter e acompanhar o manuscrito (RF-001, RF-002, RF-003, RF-005, RF-006; FL-001, FL-002; migração 0012).
import { createHash } from 'node:crypto'
import { sql } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { MODELO_SECOES, tiposEvento } from '@poc/compartilhado/manuscritos.ts'
import {
  adminLogado, bancoDeTeste, bancoDono, comOrigem, pedidoDe, pessoaLogada, revistaDeTeste, servidorDeTeste,
} from './ajudantes.ts'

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

const membro = (segundoFator = true) => pessoaLogada(app, banco, segundoFator)
type Pessoa = Awaited<ReturnType<typeof membro>>

const completo = () => ({
  titulo: 'Adsorção fictícia de H2S em zeólita NaY',
  resumo: 'Resumo fictício do trabalho.',
  palavrasChave: ['adsorção', 'zeólita', 'PSA'],
  licenca: 'CC-BY-4.0',
  declaracaoConflito: 'Os autores declaram não haver conflito de interesses.',
  resumoSimples: 'Explicação fictícia em linguagem simples.',
  secoes: MODELO_SECOES.map((s) => ({ chave: s.chave, texto: `Texto fictício de ${s.titulo}.` })),
  autores: [
    { nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '0000-0002-1825-0097', eu: true },
    { nome: 'Beto Coautor Fictício', afiliacao: 'Instituto Fictício', orcid: '', eu: false },
  ],
})

async function rascunhoNovo(autor: Pessoa, sigla: string, titulo = 'Título provisório fictício') {
  const r = await pedir(autor.cookie, 'POST', '/api/manuscritos', { sigla, titulo })
  expect(r.statusCode).toBe(201)
  return r.json() as { id: string; etapa: string; rascunho: { autores: { nome: string; eu: boolean }[]; licenca: string } }
}

// Rascunho completo e enviado: devolve o id.
async function enviado(autor: Pessoa, sigla: string) {
  const { id } = await rascunhoNovo(autor, sigla)
  expect((await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())).statusCode).toBe(200)
  expect((await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })).statusCode).toBe(200)
  return id
}

const mensagens = (r: { json: () => unknown }) => ((r.json() as { campos?: { mensagem: string }[] }).campos ?? []).map((c) => c.mensagem)

describe('submeter o manuscrito (RF-001, RF-002, RF-003)', () => {
  it('rascunho nasce na revista, com a licença dela e a pessoa como autora correspondente', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const revista = await revistaDeTeste(app, admin.cookie, [editor.id])
    const novo = await rascunhoNovo(autor, revista.sigla)
    expect(novo.etapa).toBe('rascunho')
    expect(novo.rascunho.licenca).toBe('CC-BY-4.0')
    expect(novo.rascunho.autores).toEqual([expect.objectContaining({ nome: 'Pessoa Fictícia', eu: true })])
    const lista = (await pedir(autor.cookie, 'GET', '/api/manuscritos')).json() as { id: string; revista: { sigla: string } }[]
    expect(lista.map((m) => m.id)).toContain(novo.id)
    expect(lista.find((m) => m.id === novo.id)?.revista.sigla).toBe(revista.sigla)
  })

  it('envio completo cria a V1 com hash, passa a Submetido com prazo de triagem e avisa o editor', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const revista = await revistaDeTeste(app, admin.cookie, [editor.id])
    const { id } = await rascunhoNovo(autor, revista.sigla)
    await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())
    const antes = Date.now()
    const r = await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })
    expect(r.statusCode).toBe(200)
    const m = r.json() as { etapa: string; versaoAtual: number; prazoEm: string; cienciaDadosPublicosEm: string; eventos: { tipo: string; versao: number }[] }
    expect(m.etapa).toBe('submetido')
    expect(m.versaoAtual).toBe(1)
    const dias = (Date.parse(m.prazoEm) - antes) / 86_400_000
    expect(dias).toBeGreaterThan(6.99)
    expect(dias).toBeLessThan(7.01)
    expect(m.cienciaDadosPublicosEm).not.toBeNull()
    expect(m.eventos.map((e) => [e.tipo, e.versao])).toEqual([['ciencia_dados_publicos', 1], ['submetido', 1]])

    const v = (await pedir(autor.cookie, 'GET', `/api/manuscritos/${id}/versoes/1`)).json() as Record<string, unknown>
    const conteudo = {
      titulo: v.titulo, resumo: v.resumo, palavrasChave: v.palavrasChave, licenca: v.licenca, declaracaoConflito: v.declaracaoConflito,
      resumoSimples: v.resumoSimples, secoes: v.secoes, autores: v.autores,
    }
    expect(v.hashSha256).toBe(createHash('sha256').update(JSON.stringify(conteudo)).digest('hex'))
    expect(v.autores).toEqual([
      { nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '0000-0002-1825-0097', correspondente: true },
      { nome: 'Beto Coautor Fictício', afiliacao: 'Instituto Fictício', orcid: null, correspondente: false },
    ])
    expect((v.secoes as { chave: string; titulo: string }[]).map((s) => s.titulo)).toEqual(MODELO_SECOES.map((s) => s.titulo))

    const avisos = await dono.selectFrom('avisos').select(['link', 'manuscrito_id']).where('usuario_id', '=', editor.id).where('tipo', '=', 'manuscrito_submetido').execute()
    expect(avisos).toEqual([{ link: `/m/${id}`, manuscrito_id: id }])
  })

  it('falta algo: o envio é recusado com a lista do que falta e o rascunho continua guardado', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const { sigla } = await revistaDeTeste(app, admin.cookie, [editor.id])
    const { id } = await rascunhoNovo(autor, sigla)
    const r = await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })
    expect(r.statusCode).toBe(400)
    expect(mensagens(r)).toEqual([
      'Faltam preencher: resumo, palavras-chave, afiliação de Pessoa Fictícia, declaração de conflito de interesses, '
        + 'resumo em linguagem simples, Introdução, Materiais e métodos, Resultado experimental, Conclusão, '
        + 'Revisão bibliográfica, Agradecimentos. Complete para enviar.',
    ])
    await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, { ...completo(), palavrasChave: ['uma', 'duas'] })
    expect(mensagens(await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true }))).toEqual(['Use de 3 a 6 palavras-chave.'])
    await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, { ...completo(), autores: [{ ...completo().autores[1], eu: false }] })
    expect(mensagens(await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true }))).toEqual([
      'Inclua você na lista de autores, como autor correspondente.',
    ])
    const m = (await pedir(autor.cookie, 'GET', `/api/manuscritos/${id}`)).json() as { etapa: string; rascunho: { titulo: string } }
    expect(m.etapa).toBe('rascunho')
    expect(m.rascunho.titulo).toBe(completo().titulo)
  })

  it('sem marcar a ciência do aviso de dados públicos não há envio (RF-002)', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const { sigla } = await revistaDeTeste(app, admin.cookie, [editor.id])
    const { id } = await rascunhoNovo(autor, sigla)
    await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())
    expect((await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: false })).statusCode).toBe(400)
    expect((await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, {})).statusCode).toBe(400)
  })

  it('confere ORCID, resumo simples, palavras-chave e quem é você na lista', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const { sigla } = await revistaDeTeste(app, admin.cookie, [editor.id])
    const { id } = await rascunhoNovo(autor, sigla)
    const salvar = (mudanca: object) => pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, { ...completo(), ...mudanca })
    expect(mensagens(await salvar({ autores: [{ ...completo().autores[0], orcid: '1234' }] }))).toEqual(['O ORCID tem o formato 0000-0000-0000-0000.'])
    expect(mensagens(await salvar({ resumoSimples: 'a'.repeat(601) }))).toEqual(['O resumo em linguagem simples tem 601 caracteres. O limite é 600.'])
    expect(mensagens(await salvar({ palavrasChave: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }))).toEqual(['Use de 3 a 6 palavras-chave.'])
    expect(mensagens(await salvar({ autores: completo().autores.map((a) => ({ ...a, eu: true })) }))).toEqual(['Só uma pessoa da lista pode ser você.'])
    expect((await salvar({ autores: [{ ...completo().autores[0], orcid: '0000-0002-1694-233x' }] })).statusCode).toBe(200)
  })

  it('depois do envio a V1 fica fixa: rascunho e novo envio são recusados, e o banco não deixa mudar a versão', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const { sigla } = await revistaDeTeste(app, admin.cookie, [editor.id])
    const id = await enviado(autor, sigla)
    const mudar = await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())
    expect(mudar.statusCode).toBe(409)
    expect(mensagens(mudar)).toEqual(['Este manuscrito já foi enviado; o texto ficou fixo na versão enviada.'])
    expect(mensagens(await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true }))).toEqual(['Este manuscrito já foi enviado.'])
    await expect(banco.updateTable('versoes').set({ titulo: 'Outro' }).where('manuscrito_id', '=', id).execute()).rejects.toThrow()
    await expect(dono.updateTable('versoes').set({ titulo: 'Outro' }).where('manuscrito_id', '=', id).execute()).rejects.toThrow()
    await expect(dono.deleteFrom('eventos').where('manuscrito_id', '=', id).execute()).rejects.toThrow()
    expect((await pedir(autor.cookie, 'GET', `/api/manuscritos/${id}/versoes/2`)).statusCode).toBe(404)
  })

  it('revista encerrada não recebe manuscrito novo nem envio de rascunho', async () => {
    const editor = await membro()
    const autor = await membro(false)
    const { sigla } = await revistaDeTeste(app, admin.cookie, [editor.id])
    const { id } = await rascunhoNovo(autor, sigla)
    await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())
    expect((await pedir(admin.cookie, 'POST', `/api/revistas/${sigla}/encerrar`)).statusCode).toBe(200)
    const novo = await pedir(autor.cookie, 'POST', '/api/manuscritos', { sigla, titulo: 'Outro' })
    expect(novo.statusCode).toBe(409)
    expect(mensagens(novo)).toEqual(['Esta revista não recebe novas submissões.'])
    expect(mensagens(await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true }))).toEqual([
      'Esta revista não recebe novas submissões.',
    ])
    expect((await pedir(autor.cookie, 'POST', '/api/manuscritos', { sigla: 'NAOEXISTE', titulo: 'Outro' })).statusCode).toBe(404)
  })

  it('editor que submete na própria revista: o aviso vai ao outro editor; sem outro editor, vai aos admins', async () => {
    const editorAutor = await membro()
    const outro = await membro()
    const comDois = await revistaDeTeste(app, admin.cookie, [editorAutor.id, outro.id])
    const id = await enviado(editorAutor, comDois.sigla)
    const avisos = async (usuarioId: string) =>
      dono.selectFrom('avisos').select('link').where('usuario_id', '=', usuarioId).where('manuscrito_id', '=', id).execute()
    expect(await avisos(outro.id)).toEqual([{ link: `/m/${id}` }])
    expect(await avisos(editorAutor.id)).toEqual([])
    expect(((await pedir(editorAutor.cookie, 'GET', `/api/manuscritos/${id}`)).json() as { meuPapel: string }).meuPapel).toBe('autor')

    const sozinho = await revistaDeTeste(app, admin.cookie, [editorAutor.id])
    const semOutro = await enviado(editorAutor, sozinho.sigla)
    const paraAdmin = await dono.selectFrom('avisos').select(['link', 'texto']).where('usuario_id', '=', admin.id).where('manuscrito_id', '=', semOutro).execute()
    expect(paraAdmin).toEqual([{ link: `/r/${sozinho.sigla}`, texto: `Novo manuscrito em ${sozinho.nome} sem outro editor para a triagem. Indique um editor.` }])
  })
})

describe('quem lê o manuscrito (matriz do TRD §4, RF-005, RF-006)', () => {
  let editor: Pessoa
  let autor: Pessoa
  let sigla: string

  beforeAll(async () => {
    editor = await membro()
    autor = await membro(false)
    ;({ sigla } = await revistaDeTeste(app, admin.cookie, [editor.id]))
  })

  it('outro membro, admin e editor de outra revista não abrem; sem sessão, 401', async () => {
    const id = await enviado(autor, sigla)
    const estranho = await membro()
    const editorDeOutra = await membro()
    await revistaDeTeste(app, admin.cookie, [editorDeOutra.id])
    for (const pessoa of [estranho, admin, editorDeOutra]) {
      expect((await pedir(pessoa.cookie, 'GET', `/api/manuscritos/${id}`)).statusCode).toBe(404)
      expect((await pedir(pessoa.cookie, 'GET', `/api/manuscritos/${id}/versoes/1`)).statusCode).toBe(404)
      expect((await pedir(pessoa.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())).statusCode).toBe(404)
    }
    expect((await pedir(estranho.cookie, 'GET', '/api/manuscritos')).json()).toEqual([])
    expect((await app.inject({ method: 'GET', url: `/api/manuscritos/${id}`, headers: comOrigem })).statusCode).toBe(401)
    expect((await pedir(admin.cookie, 'GET', '/api/manuscritos/0195f0f0-0000-7000-8000-000000000000')).statusCode).toBe(404)
  })

  it('o editor só vê depois do envio, sem o texto em edição, e precisa do segundo fator', async () => {
    const { id } = await rascunhoNovo(autor, sigla)
    expect((await pedir(editor.cookie, 'GET', `/api/manuscritos/${id}`)).statusCode).toBe(404)
    await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, completo())
    expect((await pedir(editor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })).statusCode).toBe(404)
    await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })
    const visto = (await pedir(editor.cookie, 'GET', `/api/manuscritos/${id}`)).json() as { meuPapel: string; rascunho: unknown; eventos: { tipo: string }[] }
    expect(visto.meuPapel).toBe('editor')
    expect(visto.rascunho).toBeNull()
    expect(visto.eventos.map((e) => e.tipo)).toEqual(['ciencia_dados_publicos', 'submetido'])
    expect((await pedir(editor.cookie, 'GET', `/api/manuscritos/${id}/versoes/1`)).statusCode).toBe(200)

    const semFator = await membro(false)
    await pedir(admin.cookie, 'PUT', `/api/revistas/${sigla}/editores`, { editores: [editor.id, semFator.id] })
    expect((await pedir(semFator.cookie, 'GET', `/api/manuscritos/${id}`)).statusCode).toBe(403)
  })

  it('o autor nunca recebe quem revisou; o revisor vê só o que é dele (RF-006)', async () => {
    const id = await enviado(autor, sigla)
    const revisor = await membro()
    await dono.updateTable('usuarios').set({ nome: 'Revisora Secreta Fictícia' }).where('id', '=', revisor.id).execute()
    await dono.insertInto('acesso').values({ manuscrito_id: id, usuario_id: revisor.id, papel: 'revisor', numero_revisor: 1, concedido_por: editor.id }).execute()
    await dono.insertInto('eventos').values([
      { manuscrito_id: id, tipo: 'convite_aceito', papel_ator: 'revisor', ator_id: revisor.id, numero_revisor: 1, visivel_para: ['autor', 'editor', 'revisor'] },
      { manuscrito_id: id, tipo: 'convite_recusado', papel_ator: 'revisor', ator_id: editor.id, motivo: 'Motivo só do editor.', visivel_para: ['editor'] },
    ]).execute()

    const doAutor = await pedir(autor.cookie, 'GET', `/api/manuscritos/${id}`)
    const texto = doAutor.body
    for (const proibido of [revisor.id, revisor.email, 'Revisora Secreta', editor.id, 'Motivo só do editor']) expect(texto).not.toContain(proibido)
    const eventos = (doAutor.json() as { eventos: { tipo: string; papel: string; numeroRevisor: number | null }[] }).eventos
    expect(eventos.at(-1)).toEqual(expect.objectContaining({ tipo: 'convite_aceito', papel: 'revisor', numeroRevisor: 1 }))

    const doRevisor = (await pedir(revisor.cookie, 'GET', `/api/manuscritos/${id}`)).json() as { meuPapel: string; rascunho: unknown; eventos: { tipo: string }[] }
    expect(doRevisor.meuPapel).toBe('revisor')
    expect(doRevisor.rascunho).toBeNull()
    expect(doRevisor.eventos.map((e) => e.tipo)).toEqual(['submetido', 'convite_aceito'])
  })
})

describe('tipos de evento (migração 0012)', () => {
  it('a lista do banco é a mesma do código, e tipo fora dela é recusado', async () => {
    const { rows } = await sql<{ def: string }>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'eventos_tipo_check'
    `.execute(dono)
    const doBanco = [...(rows[0]?.def ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1])
    expect(doBanco.toSorted()).toEqual([...tiposEvento].toSorted())
    const autor = await membro(false)
    const editor = await membro()
    const { sigla } = await revistaDeTeste(app, admin.cookie, [editor.id])
    const id = await enviado(autor, sigla)
    await expect(
      dono.insertInto('eventos').values({ manuscrito_id: id, tipo: 'tipo_inventado', papel_ator: 'sistema', visivel_para: [] }).execute(),
    ).rejects.toThrow(/eventos_tipo_check/)
  })
})
