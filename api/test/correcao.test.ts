// Correção e retratação (RF-023; FL-010): a versão nova com nota, a página que abre a mais nova e guarda as
// anteriores, o aviso de retratação antes do texto, os avisos aos autores, o evento na linha do tempo e quem pode.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { adminLogado, bancoDeTeste, bancoDono, pedidoDe, servidorDeTeste } from './ajudantes.ts'
import { ajudantesDePublicacao } from './publicacao-de-teste.ts'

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

const { membro, publicada, correcaoDe, lerPublica, pagina, eventosDe, avisosDe, mensagens } = ajudantesDePublicacao(() => ({ app, banco, dono, admin, pedir }))

describe('correção', () => {
  it('grava a versão 2 com a nota, a página abre a nova e a versão 1 continua no ar', async () => {
    const c = await publicada()
    const antes = await lerPublica(c.sufixo)
    expect(await pagina(`/REQ/${c.sufixo}`)).toContain('Texto fictício de Introdução.')
    const corpo = correcaoDe(antes, { secoes: correcaoDe(antes).secoes.map((s) => (s.chave === 'introducao' ? { ...s, texto: 'Introdução corrigida fictícia.' } : s)) })
    const r = await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, corpo)
    expect(r.statusCode).toBe(201)
    const nova = r.json() as Publicacao
    expect(nova).toMatchObject({ versao: 2, versaoAtual: 2, situacao: 'corrigida', registro: antes.registro })
    expect(nova.versoes.map((v) => [v.numero, v.nota])).toEqual([
      [1, null],
      [2, 'Corrigida a afiliação fictícia.'],
    ])

    // O cache da página foi limpo: a página do registro já mostra a versão 2, a nota e o caminho da anterior.
    const atual = await pagina(`/REQ/${c.sufixo}`)
    expect(atual).toContain('Introdução corrigida fictícia.')
    expect(atual).toMatch(/Versão corrigida em \d{2}\/\d{2}\/\d{4}: Corrigida a afiliação fictícia\./)
    expect(atual).toContain(`href="/REQ/${c.sufixo}.v1">Ver a versão anterior.</a>`)

    const v1 = await app.inject({ method: 'GET', url: `/api/publicacoes/${c.sufixo}/versoes/1` })
    expect(v1.statusCode).toBe(200)
    expect(v1.json()).toMatchObject({ versao: 1, versaoAtual: 2, situacao: 'corrigida' })
    const paginaV1 = await pagina(`/REQ/${c.sufixo}.v1`)
    expect(paginaV1).toContain('Texto fictício de Introdução.')
    expect(paginaV1).toContain('Esta é a versão 1')
    expect((await app.inject({ method: 'GET', url: `/api/publicacoes/${c.sufixo}/versoes/9` })).statusCode).toBe(404)
    expect((await app.inject({ method: 'GET', url: `/REQ/${c.sufixo}.v9` })).statusCode).toBe(404)

    const avisos = await avisosDe(c.autor.id)
    expect(avisos.at(-1)).toMatchObject({ link: `/REQ/${c.sufixo}` })
    const eventos = await eventosDe(c.id)
    expect(eventos.at(-1)).toEqual({ tipo: 'correcao_publicada', papel_ator: 'editor', motivo: 'Corrigida a afiliação fictícia.' })
  })

  it('uma segunda correção faz a versão 3 e a página da 2 liga a anterior e a atual', async () => {
    const c = await publicada()
    const v1 = await lerPublica(c.sufixo)
    expect((await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, correcaoDe(v1, { titulo: 'Título corrigido fictício' }))).statusCode).toBe(201)
    const v2 = await lerPublica(c.sufixo)
    const r = await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, correcaoDe(v2, { resumo: 'Resumo corrigido fictício.', nota: 'Resumo ajustado.' }))
    expect(r.json()).toMatchObject({ versao: 3, titulo: 'Título corrigido fictício', resumo: 'Resumo corrigido fictício.' })
    const paginaV2 = await pagina(`/REQ/${c.sufixo}.v2`)
    expect(paginaV2).toContain(`href="/REQ/${c.sufixo}.v1">Ver a versão anterior.</a>`)
    expect(paginaV2).toContain(`href="/REQ/${c.sufixo}">Ver a versão atual.</a>`)
  })

  it('pede a nota, uma mudança de verdade e o que a publicação precisa ter', async () => {
    const c = await publicada()
    const p = await lerPublica(c.sufixo)
    const url = `/api/publicacoes/${c.sufixo}/correcao`
    const semNota = await pedir(c.editor.cookie, 'POST', url, correcaoDe(p, { titulo: 'Outro título fictício', nota: ' ' }))
    expect(semNota.statusCode).toBe(400)
    expect(mensagens(semNota)).toContain('Escreva o que mudou nesta correção. A nota fica visível na página.')
    const igual = await pedir(c.editor.cookie, 'POST', url, correcaoDe(p))
    expect(igual.statusCode).toBe(400)
    expect(mensagens(igual)).toContain('A correção não muda nada na versão publicada.')
    const semResumo = await pedir(c.editor.cookie, 'POST', url, correcaoDe(p, { resumo: '' }))
    expect(semResumo.statusCode).toBe(400)
    expect(mensagens(semResumo).join(' ')).toContain('resumo')
    const doisCorrespondentes = await pedir(c.editor.cookie, 'POST', url, correcaoDe(p, { autores: p.autores.map((a) => ({ ...a, correspondente: true })) }))
    expect(mensagens(doisCorrespondentes)).toContain('Só um autor pode ser o correspondente.')
    expect((await lerPublica(c.sufixo)).versao).toBe(1)
  })

  it('só o editor da revista com segundo fator corrige; autor, outro membro e visitante não', async () => {
    const c = await publicada()
    const p = await lerPublica(c.sufixo)
    const corpo = correcaoDe(p, { titulo: 'Título de quem não pode' })
    const url = `/api/publicacoes/${c.sufixo}/correcao`
    expect((await pedir(c.autor.cookie, 'POST', url, corpo)).statusCode).toBe(404)
    expect((await pedir((await membro()).cookie, 'POST', url, corpo)).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url, payload: corpo, headers: { origin: 'https://app.teste' } })).statusCode).toBe(401)
    const semFator = await membro(false)
    await dono.insertInto('editores_revista').values({ revista_id: c.revista.id, usuario_id: semFator.id, adicionado_por: admin.id }).execute()
    expect((await pedir(semFator.cookie, 'POST', url, corpo)).statusCode).toBe(403)
    expect((await pedir(admin.cookie, 'POST', url, corpo)).statusCode).toBe(404)
    expect((await lerPublica(c.sufixo)).versao).toBe(1)
  })

  it('o editor que é autor da publicação não corrige a própria', async () => {
    const c = await publicada()
    const autorComFator = await membro()
    await dono.insertInto('acesso').values({ manuscrito_id: c.id, usuario_id: autorComFator.id, papel: 'autor', concedido_por: c.autor.id }).execute()
    await dono.insertInto('editores_revista').values({ revista_id: c.revista.id, usuario_id: autorComFator.id, adicionado_por: admin.id }).execute()
    const p = await lerPublica(c.sufixo)
    expect((await pedir(autorComFator.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, correcaoDe(p, { titulo: 'Corrigido pelo próprio autor' }))).statusCode).toBe(404)
    expect((await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, correcaoDe(p, { titulo: 'Corrigido pelo outro editor' }))).statusCode).toBe(201)
  })
})

describe('retratação', () => {
  it('mantém a página com o aviso e o motivo antes do texto e avisa os autores', async () => {
    const c = await publicada()
    expect(await pagina(`/REQ/${c.sufixo}`)).not.toContain('foi retratada')
    const r = await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/retratacao`, { motivo: 'Dados fictícios inconsistentes' })
    expect(r.statusCode).toBe(200)
    const p = r.json() as Publicacao
    expect(p.situacao).toBe('retratada')
    expect(p.retratacao?.motivo).toBe('Dados fictícios inconsistentes')
    expect(p.secoes).not.toBeNull()
    const html = await pagina(`/REQ/${c.sufixo}`)
    expect(html).toMatch(/Esta publicação foi retratada em \d{2}\/\d{2}\/\d{4}\. Motivo: Dados fictícios inconsistentes\./)
    expect(html.indexOf('foi retratada')).toBeLessThan(html.indexOf('<article'))
    expect((await eventosDe(c.id)).at(-1)).toEqual({ tipo: 'retratado', papel_ator: 'editor', motivo: 'Dados fictícios inconsistentes' })
    expect((await avisosDe(c.autor.id)).at(-1)).toMatchObject({ link: `/REQ/${c.sufixo}` })
    expect((await lerPublica(c.sufixo)).situacao).toBe('retratada')
  })

  it('pede o motivo, não retrata duas vezes e uma correção depois mantém a retratação', async () => {
    const c = await publicada()
    const url = `/api/publicacoes/${c.sufixo}/retratacao`
    const semMotivo = await pedir(c.editor.cookie, 'POST', url, { motivo: '' })
    expect(mensagens(semMotivo)).toContain('Escreva o motivo da retratação.')
    for (const p of [c.autor, await membro(), admin]) expect((await pedir(p.cookie, 'POST', url, { motivo: 'Motivo de quem não pode' })).statusCode).toBe(404)
    expect((await pedir(c.editor.cookie, 'POST', url, { motivo: 'Erro fictício grave' })).statusCode).toBe(200)
    const outra = await pedir(c.editor.cookie, 'POST', url, { motivo: 'De novo' })
    expect(outra.statusCode).toBe(409)
    expect(mensagens(outra)).toContain('Esta publicação já foi retratada.')
    const p = await lerPublica(c.sufixo)
    const corrigida = await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, correcaoDe(p, { titulo: 'Título após a retratação' }))
    expect(corrigida.json()).toMatchObject({ versao: 2, situacao: 'retratada', retratacao: { motivo: 'Erro fictício grave' } })
  })
})
