// Roteiro de revisão por seção (RF-026; FL-012, FL-014): o admin grava, o revisor vê junto do parecer.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { MAX_ORIENTACAO } from '@poc/compartilhado/revisao.ts'
import { adminLogado, bancoDeTeste, bancoDono, criarPessoa, entrar, pedidoDe, servidorDeTeste } from './ajudantes.ts'
import { ajudantesDeRevisao } from './revisao-de-teste.ts'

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

const { membro, mensagens, cenario, aceitar } = ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir }))

const METODOS = 'Confira se os métodos fictícios permitem repetir o experimento.'
const RESULTADOS = 'Veja se cada resultado fictício tem a incerteza indicada.'

const gravar = (sigla: string, secoes: { secao: string; orientacao: string }[], cookie = admin.cookie) =>
  pedir(cookie, 'PUT', `/api/revistas/${sigla}/roteiro`, { secoes })

describe('admin grava o roteiro', () => {
  it('guarda na ordem do modelo, troca o texto e tira a seção vazia', async () => {
    const c = await cenario({ receber: false })
    const r = await gravar(c.revista.sigla, [{ secao: 'resultados', orientacao: RESULTADOS }, { secao: 'metodos', orientacao: `  ${METODOS}  ` }])
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual([{ secao: 'metodos', orientacao: METODOS }, { secao: 'resultados', orientacao: RESULTADOS }])

    const linha = await dono.selectFrom('roteiros_secao').select('updated_by').where('revista_id', '=', c.revista.id).where('secao', '=', 'metodos').executeTakeFirstOrThrow()
    expect(linha.updated_by).toBe(admin.id)

    const trocado = await gravar(c.revista.sigla, [{ secao: 'metodos', orientacao: 'Outra orientação fictícia.' }, { secao: 'resultados', orientacao: '' }])
    expect(trocado.json()).toEqual([{ secao: 'metodos', orientacao: 'Outra orientação fictícia.' }])
    expect((await pedir(admin.cookie, 'GET', `/api/revistas/${c.revista.sigla}/roteiro`)).json()).toEqual([{ secao: 'metodos', orientacao: 'Outra orientação fictícia.' }])

    expect((await gravar(c.revista.sigla, [])).json()).toEqual([])
  })

  it('recusa seção fora do modelo, seção repetida e orientação longa demais', async () => {
    const c = await cenario({ receber: false })
    expect((await gravar(c.revista.sigla, [{ secao: 'discussao', orientacao: 'x' }])).statusCode).toBe(400)
    const repetida = await gravar(c.revista.sigla, [{ secao: 'metodos', orientacao: 'a' }, { secao: 'metodos', orientacao: 'b' }])
    expect(repetida.statusCode).toBe(400)
    expect(mensagens(repetida)).toContain('Cada seção aparece uma vez só.')
    const longa = await gravar(c.revista.sigla, [{ secao: 'metodos', orientacao: 'x'.repeat(MAX_ORIENTACAO + 1) }])
    expect(longa.statusCode).toBe(400)
    expect(mensagens(longa)).toContain(`Use no máximo ${MAX_ORIENTACAO} caracteres em cada seção.`)
  })

  it('revista que não existe dá 404', async () => {
    expect((await gravar('NAOEXISTE', [])).statusCode).toBe(404)
    expect((await pedir(admin.cookie, 'GET', '/api/revistas/NAOEXISTE/roteiro')).statusCode).toBe(404)
  })
})

describe('revisor vê o roteiro ao lado do parecer', () => {
  it('o parecer traz o roteiro da revista', async () => {
    const c = await cenario()
    await gravar(c.revista.sigla, [{ secao: 'metodos', orientacao: METODOS }])
    await aceitar(c, c.r1)
    const parecer = await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)
    expect(parecer.statusCode).toBe(200)
    expect((parecer.json() as { roteiro: unknown }).roteiro).toEqual([{ secao: 'metodos', orientacao: METODOS }])
  })

  it('sem roteiro, o parecer traz a lista vazia', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)).json()).toMatchObject({ roteiro: [] })
  })
})

describe('matriz de permissões', () => {
  // Como as outras rotas só do admin, quem não é admin recebe 404 (sem_acesso).
  it('editor e membro comum não leem nem gravam o roteiro', async () => {
    const c = await cenario({ receber: false })
    const comum = await membro()
    for (const p of [c.editor, comum]) {
      expect((await pedir(p.cookie, 'GET', `/api/revistas/${c.revista.sigla}/roteiro`)).statusCode).toBe(404)
      expect((await gravar(c.revista.sigla, [{ secao: 'metodos', orientacao: METODOS }], p.cookie)).statusCode).toBe(404)
    }
    expect(await dono.selectFrom('roteiros_secao').select('secao').where('revista_id', '=', c.revista.id).execute()).toEqual([])
  })

  it('admin sem segundo fator não grava', async () => {
    const c = await cenario({ receber: false })
    const semFator = await criarPessoa(banco, { papel: 'admin' })
    const { cookie } = await entrar(app, semFator.email)
    expect((await gravar(c.revista.sigla, [{ secao: 'metodos', orientacao: METODOS }], cookie)).statusCode).toBe(403)
  })

  it('sem login dá 401', async () => {
    const c = await cenario({ receber: false })
    expect((await pedir('', 'GET', `/api/revistas/${c.revista.sigla}/roteiro`)).statusCode).toBe(401)
    expect((await gravar(c.revista.sigla, [], '')).statusCode).toBe(401)
  })
})
