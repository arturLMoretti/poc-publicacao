// Revistas, editores e membros convidados (RF-034, FL-014).
import { randomInt } from 'node:crypto'
import { sql } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { PRAZOS_PADRAO } from '@poc/compartilhado/revistas.ts'
import {
  adminLogado, bancoDeTeste, bancoDono, comOrigem, criarPessoa, entrar, ligarSegundoFator, servidorDeTeste,
} from './ajudantes.ts'

const banco = bancoDeTeste()
const dono = bancoDono()
let app: FastifyInstance
let admin: Awaited<ReturnType<typeof adminLogado>>

beforeAll(async () => {
  app = await servidorDeTeste(banco)
  await app.ready()
  admin = await adminLogado(app, banco)
})

afterAll(async () => {
  await app.close()
  await banco.destroy()
  await dono.destroy()
})

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const siglaNova = () => `T${Array.from({ length: 7 }, () => LETRAS[randomInt(LETRAS.length)]).join('')}`

async function pessoaLogada(segundoFator = true) {
  const pessoa = await criarPessoa(banco)
  const { cookie } = await entrar(app, pessoa.email)
  return { ...pessoa, cookie: segundoFator ? (await ligarSegundoFator(app, cookie)).cookie : cookie }
}

type Pessoa = Awaited<ReturnType<typeof pessoaLogada>>

const pedir = (cookie: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, headers: { ...comOrigem, cookie }, ...(payload ? { payload } : {}) })

const dados = (nome = 'Revista Fictícia de Testes') => ({ nome, descricao: '', area: 'Química', licencaPadrao: 'CC-BY-4.0', prazos: PRAZOS_PADRAO })

async function criarRevista(editores: string[], sigla = siglaNova()) {
  const r = await pedir(admin.cookie, 'POST', '/api/revistas', { ...dados(), sigla: sigla.toLowerCase(), editores })
  expect(r.statusCode).toBe(201)
  return r.json() as { id: string; sigla: string; nome: string }
}

async function avisosDe(usuarioId: string, tipo: string) {
  return dono.selectFrom('avisos').select(['texto', 'link']).where('usuario_id', '=', usuarioId).where('tipo', '=', tipo).execute()
}

// Manuscrito em andamento com o editor no acesso, direto no banco (as rotas de submissão vêm no lote 2).
async function manuscrito(revistaId: string, autorId: string, editorId: string, titulo = 'Adsorção fictícia em zeólita') {
  const m = await dono
    .insertInto('manuscritos')
    .values({ revista_id: revistaId, criado_por: autorId, titulo, licenca: 'CC-BY-4.0', etapa: 'em_revisao' })
    .returning('id')
    .executeTakeFirstOrThrow()
  await dono.insertInto('acesso').values([
    { manuscrito_id: m.id, usuario_id: autorId, papel: 'autor', concedido_por: autorId },
    { manuscrito_id: m.id, usuario_id: editorId, papel: 'editor', concedido_por: admin.id },
  ]).execute()
  return m.id
}

async function conviteDeRevisao(manuscritoId: string, revisorId: string, editorId: string) {
  const versao = await dono
    .insertInto('versoes')
    .values({
      manuscrito_id: manuscritoId, numero: 1, secoes: sql`'[]'::jsonb`, autores: sql`'[]'::jsonb`, enviada_por: editorId,
      hash_sha256: 'a'.repeat(64), licenca: 'CC-BY-4.0', titulo: 'Versão fictícia',
    })
    .returning('id')
    .executeTakeFirstOrThrow()
  const rodada = await dono.insertInto('rodadas').values({ manuscrito_id: manuscritoId, numero: 1, versao_id: versao.id }).returning('id').executeTakeFirstOrThrow()
  const convite = await dono
    .insertInto('convites_revisao')
    .values({ rodada_id: rodada.id, revisor_id: revisorId, convidado_por: editorId, situacao: 'aceito' })
    .returning('id')
    .executeTakeFirstOrThrow()
  await dono.insertInto('acesso').values({ manuscrito_id: manuscritoId, usuario_id: revisorId, papel: 'revisor', numero_revisor: 1, concedido_por: editorId }).execute()
  const parecer = await dono.insertInto('pareceres').values({ convite_id: convite.id, situacao: 'rascunho' }).returning('id').executeTakeFirstOrThrow()
  return { conviteId: convite.id, parecerId: parecer.id }
}

describe('admin cria e muda revistas', () => {
  it('cria com editores, prazos padrão e aviso para o editor', async () => {
    const editor = await criarPessoa(banco)
    const sigla = siglaNova()
    const revista = await criarRevista([editor.id], sigla)
    expect(revista).toMatchObject({
      sigla, nome: 'Revista Fictícia de Testes', descricao: null, area: 'Química', licencaPadrao: 'CC-BY-4.0',
      prazos: PRAZOS_PADRAO, situacao: 'ativa', encerradaEm: null, editores: [{ id: editor.id, nome: 'Pessoa Fictícia' }],
      publicacoes: 0, manuscritosEmAndamento: 0, souEditor: false,
    })
    expect(await avisosDe(editor.id, 'editor_adicionado')).toEqual([
      { texto: 'Você agora é editor da revista Revista Fictícia de Testes. Editores usam o app com o segundo fator ligado.', link: `/r/${sigla}` },
    ])
  })

  it('recusa sigla repetida, sem editor e editor que não é membro', async () => {
    const editor = await criarPessoa(banco)
    const { sigla } = await criarRevista([editor.id])
    const repetida = await pedir(admin.cookie, 'POST', '/api/revistas', { ...dados(), sigla, editores: [editor.id] })
    expect(repetida.statusCode).toBe(400)
    expect(repetida.json().campos).toEqual([{ campo: 'sigla', mensagem: `Já existe uma revista com a sigla ${sigla}.` }])

    const semEditor = await pedir(admin.cookie, 'POST', '/api/revistas', { ...dados(), sigla: siglaNova(), editores: [] })
    expect(semEditor.json().campos).toEqual([{ campo: 'editores', mensagem: 'Escolha pelo menos um editor.' }])

    const estranho = await pedir(admin.cookie, 'POST', '/api/revistas', { ...dados(), sigla: siglaNova(), editores: ['0195f0f0-0000-7000-8000-000000000000'] })
    expect(estranho.json().campos).toEqual([{ campo: 'editores', mensagem: 'Escolha só pessoas que são membros do app.' }])

    const siglaRuim = await pedir(admin.cookie, 'POST', '/api/revistas', { ...dados(), sigla: 'com espaço', editores: [editor.id] })
    expect(siglaRuim.json().campos[0].campo).toBe('sigla')
  })

  it('muda os dados sem mudar a sigla', async () => {
    const editor = await criarPessoa(banco)
    const { sigla } = await criarRevista([editor.id])
    const novos = { ...dados('Nome Novo'), descricao: 'Sobre a revista.', licencaPadrao: 'CC0-1.0', prazos: { ...PRAZOS_PADRAO, parecer: 30 }, sigla: 'OUTRA' }
    const r = await pedir(admin.cookie, 'PATCH', `/api/revistas/${sigla}`, novos)
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ sigla, nome: 'Nome Novo', descricao: 'Sobre a revista.', licencaPadrao: 'CC0-1.0', prazos: { parecer: 30 } })
    expect((await pedir(admin.cookie, 'PATCH', '/api/revistas/NAOEXISTE', novos)).statusCode).toBe(404)
  })
})

describe('quem vê cada revista', () => {
  it('membro vê as ativas; a encerrada só o admin e os editores dela', async () => {
    const editor = await pessoaLogada(false)
    const membro = await pessoaLogada(false)
    const { sigla } = await criarRevista([editor.id])
    const lista = async (cookie: string) => ((await pedir(cookie, 'GET', '/api/revistas')).json() as { sigla: string }[]).map((r) => r.sigla)
    expect(await lista(membro.cookie)).toContain(sigla)

    const encerrada = await pedir(admin.cookie, 'POST', `/api/revistas/${sigla}/encerrar`)
    expect(encerrada.json()).toMatchObject({ situacao: 'encerrada' })
    expect(encerrada.json().encerradaEm).not.toBeNull()
    expect((await pedir(admin.cookie, 'POST', `/api/revistas/${sigla}/encerrar`)).json().situacao).toBe('encerrada')

    expect(await lista(membro.cookie)).not.toContain(sigla)
    expect((await pedir(membro.cookie, 'GET', `/api/revistas/${sigla}`)).statusCode).toBe(404)
    expect(await lista(admin.cookie)).toContain(sigla)
    const doEditor = await pedir(editor.cookie, 'GET', `/api/revistas/${sigla.toLowerCase()}`)
    expect(doEditor.json()).toMatchObject({ sigla, souEditor: true })
  })

  it('sem login não vê nada', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/revistas' })).statusCode).toBe(401)
  })
})

describe('apagar revista', () => {
  it('apaga a revista sem manuscritos, com editores e membros', async () => {
    const editor = await pessoaLogada()
    const revisor = await criarPessoa(banco)
    const { sigla } = await criarRevista([editor.id])
    await pedir(editor.cookie, 'POST', `/api/revistas/${sigla}/membros`, { email: revisor.email, papel: 'revisor' })
    expect((await pedir(admin.cookie, 'DELETE', `/api/revistas/${sigla}`)).statusCode).toBe(204)
    expect((await pedir(admin.cookie, 'GET', `/api/revistas/${sigla}`)).statusCode).toBe(404)
  })

  it('recusa apagar com manuscritos ou publicações', async () => {
    const editor = await criarPessoa(banco)
    const autor = await criarPessoa(banco)
    const revista = await criarRevista([editor.id])
    const manuscritoId = await manuscrito(revista.id, autor.id, editor.id)
    const comManuscrito = await pedir(admin.cookie, 'DELETE', `/api/revistas/${revista.sigla}`)
    expect(comManuscrito.statusCode).toBe(409)
    expect(comManuscrito.json().campos[0].mensagem).toMatch(/^Esta revista tem 1 manuscrito e não pode ser apagada/)

    const registro = await dono.insertInto('registros').values({ ano: 2026, numero: randomInt(1, 99_999) }).returning('id').executeTakeFirstOrThrow()
    await dono.insertInto('publicacoes').values({ registro_id: registro.id, manuscrito_id: manuscritoId, revista_id: revista.id }).execute()
    const comPublicacao = await pedir(admin.cookie, 'DELETE', `/api/revistas/${revista.sigla}`)
    expect(comPublicacao.json().campos).toEqual([{
      campo: 'revista',
      mensagem: 'Esta revista tem 1 publicação e não pode ser apagada, porque os registros são permanentes. Você pode encerrá-la: ela deixa de receber submissões e as páginas continuam no ar.',
    }])
    expect((await pedir(admin.cookie, 'GET', `/api/revistas/${revista.sigla}`)).json()).toMatchObject({ publicacoes: 1, manuscritosEmAndamento: 1 })
  })
})

describe('trocar editores', () => {
  it('editor sem manuscritos sai direto e recebe aviso', async () => {
    const [primeiro, segundo] = [await criarPessoa(banco), await criarPessoa(banco)]
    const { sigla } = await criarRevista([primeiro.id])
    const r = await pedir(admin.cookie, 'PUT', `/api/revistas/${sigla}/editores`, { editores: [segundo.id] })
    expect(r.statusCode).toBe(200)
    expect(r.json().editores.map((e: { id: string }) => e.id)).toEqual([segundo.id])
    expect(await avisosDe(primeiro.id, 'editor_removido')).toHaveLength(1)
    expect(await avisosDe(segundo.id, 'editor_adicionado')).toHaveLength(1)
  })

  it('editor com manuscritos só sai com alguém que assuma', async () => {
    const [sai, assume, autor] = [await criarPessoa(banco), await criarPessoa(banco), await criarPessoa(banco)]
    const revista = await criarRevista([sai.id])
    const manuscritoId = await manuscrito(revista.id, autor.id, sai.id)
    const url = `/api/revistas/${revista.sigla}/editores`

    const semSubstituto = await pedir(admin.cookie, 'PUT', url, { editores: [assume.id] })
    expect(semSubstituto.statusCode).toBe(409)
    expect(semSubstituto.json().campos).toEqual([
      { campo: `substitutos.${sai.id}`, mensagem: 'Pessoa Fictícia cuida de 1 manuscrito em andamento. Indique quem assume antes de remover.' },
    ])

    const autorAssume = await pedir(admin.cookie, 'PUT', url, { editores: [autor.id], substitutos: [{ sai: sai.id, assume: autor.id }] })
    expect(autorAssume.json().campos[0].mensagem).toMatch(/é autor de um desses manuscritos/)

    const ok = await pedir(admin.cookie, 'PUT', url, { editores: [assume.id], substitutos: [{ sai: sai.id, assume: assume.id }] })
    expect(ok.statusCode).toBe(200)
    const acessos = await dono.selectFrom('acesso').select(['usuario_id', 'revogado_em']).where('manuscrito_id', '=', manuscritoId).where('papel', '=', 'editor').execute()
    expect(acessos.find((a) => a.usuario_id === sai.id)?.revogado_em).not.toBeNull()
    expect(acessos.find((a) => a.usuario_id === assume.id)?.revogado_em).toBeNull()
    expect((await avisosDe(assume.id, 'manuscritos_assumidos'))[0]?.texto).toBe(
      'Você assumiu 1 manuscrito da revista Revista Fictícia de Testes, que estavam com Pessoa Fictícia.',
    )
  })
})

describe('editores cuidam de revisores e autores convidados', () => {
  let editor: Pessoa
  let revista: { id: string; sigla: string }

  beforeAll(async () => {
    editor = await pessoaLogada()
    revista = await criarRevista([editor.id])
  })

  const url = () => `/api/revistas/${revista.sigla}/membros`

  it('adiciona, lista e tira um autor convidado', async () => {
    const autor = await criarPessoa(banco)
    const r = await pedir(editor.cookie, 'POST', url(), { email: autor.email, papel: 'autor' })
    expect(r.statusCode).toBe(201)
    expect(r.json()).toContainEqual(expect.objectContaining({ usuarioId: autor.id, papel: 'autor', email: autor.email }))
    expect((await pedir(editor.cookie, 'POST', url(), { email: autor.email, papel: 'autor' })).statusCode).toBe(201)
    expect((await avisosDe(autor.id, 'membro_revista_adicionado'))).toHaveLength(1)

    expect((await pedir(editor.cookie, 'DELETE', `${url()}/autor/${autor.id}`)).statusCode).toBe(204)
    expect((await pedir(editor.cookie, 'DELETE', `${url()}/autor/${autor.id}`)).statusCode).toBe(404)
    expect((await pedir(editor.cookie, 'GET', url())).json()).not.toContainEqual(expect.objectContaining({ usuarioId: autor.id }))
    expect(await avisosDe(autor.id, 'membro_revista_removido')).toHaveLength(1)
  })

  it('recusa e-mail de quem não é membro', async () => {
    const r = await pedir(editor.cookie, 'POST', url(), { email: 'ninguem@exemplo.test', papel: 'revisor' })
    expect(r.statusCode).toBe(400)
    expect(r.json().campos).toEqual([{ campo: 'email', mensagem: 'Não há membro com este e-mail.' }])
  })

  it('tirar o revisor cancela o convite aberto e avisa o editor', async () => {
    const [revisor, autor] = [await criarPessoa(banco), await criarPessoa(banco)]
    await pedir(editor.cookie, 'POST', url(), { email: revisor.email, papel: 'revisor' })
    const manuscritoId = await manuscrito(revista.id, autor.id, editor.id, 'Estudo fictício de adsorção')
    const { conviteId, parecerId } = await conviteDeRevisao(manuscritoId, revisor.id, editor.id)

    expect((await pedir(editor.cookie, 'DELETE', `${url()}/revisor/${revisor.id}`)).statusCode).toBe(204)
    const convite = await dono.selectFrom('convites_revisao').select(['situacao', 'motivo_cancelamento']).where('id', '=', conviteId).executeTakeFirstOrThrow()
    expect(convite).toEqual({ situacao: 'cancelado', motivo_cancelamento: 'O revisor saiu da revista' })
    const parecer = await dono.selectFrom('pareceres').select('situacao').where('id', '=', parecerId).executeTakeFirstOrThrow()
    expect(parecer.situacao).toBe('descartado')
    const acesso = await dono.selectFrom('acesso').select('revogado_em').where('manuscrito_id', '=', manuscritoId).where('usuario_id', '=', revisor.id).executeTakeFirstOrThrow()
    expect(acesso.revogado_em).not.toBeNull()
    expect((await avisosDe(editor.id, 'convite_cancelado')).map((a) => a.texto)).toContain(
      "Pessoa Fictícia saiu da revista e o convite para 'Estudo fictício de adsorção' foi cancelado.",
    )
  })
})

describe('matriz de permissões', () => {
  it('membro comum não cria, muda nem apaga revista', async () => {
    const membro = await pessoaLogada()
    const { sigla } = await criarRevista([membro.id])
    expect((await pedir(membro.cookie, 'POST', '/api/revistas', { ...dados(), sigla: siglaNova(), editores: [membro.id] })).statusCode).toBe(404)
    expect((await pedir(membro.cookie, 'PATCH', `/api/revistas/${sigla}`, dados())).statusCode).toBe(404)
    expect((await pedir(membro.cookie, 'POST', `/api/revistas/${sigla}/encerrar`)).statusCode).toBe(404)
    expect((await pedir(membro.cookie, 'DELETE', `/api/revistas/${sigla}`)).statusCode).toBe(404)
    expect((await pedir(membro.cookie, 'PUT', `/api/revistas/${sigla}/editores`, { editores: [membro.id] })).statusCode).toBe(404)
  })

  it('admin sem segundo fator não mexe em revista', async () => {
    const semFator = await criarPessoa(banco, { papel: 'admin' })
    const { cookie } = await entrar(app, semFator.email)
    expect((await pedir(cookie, 'POST', '/api/revistas', { ...dados(), sigla: siglaNova(), editores: [semFator.id] })).statusCode).toBe(403)
  })

  it('membros da revista: só editor dela, com segundo fator; o admin não entra', async () => {
    const editor = await pessoaLogada(false)
    const outroEditor = await pessoaLogada()
    const { sigla } = await criarRevista([editor.id])
    await criarRevista([outroEditor.id])
    const url = `/api/revistas/${sigla}/membros`
    expect((await pedir(editor.cookie, 'GET', url)).statusCode).toBe(403)
    expect((await pedir(outroEditor.cookie, 'GET', url)).statusCode).toBe(404)
    expect((await pedir(admin.cookie, 'GET', url)).statusCode).toBe(404)
  })
})
