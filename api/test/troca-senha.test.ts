// Troca de senha: pelo link que o admin gera (AM-003, AM-004) e pela própria pessoa (AM-002, AM-006).
import { sql } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  adminLogado, bancoDeTeste, bancoDono, comOrigem, criarPessoa, entrar, ligarSegundoFator, SENHA, SENHA_VAZADA, servidorDeTeste,
} from './ajudantes.ts'

const banco = bancoDeTeste()
const dono = bancoDono()
const NOVA = 'outra senha de teste bem longa'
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

async function gerarLink(usuarioId: string) {
  const r = await app.inject({ method: 'POST', url: `/api/pessoas/${usuarioId}/troca-senha`, headers: { ...comOrigem, cookie: admin.cookie } })
  return { resposta: r, token: String(r.json().link).split('/troca-senha/')[1] ?? '' }
}

const usarLink = (token: string, senha = NOVA) => app.inject({ method: 'POST', url: `/api/troca-senha/${token}`, headers: comOrigem, payload: { senha } })
const avisosDe = (id: string) => banco.selectFrom('avisos').select(['tipo', 'texto']).where('usuario_id', '=', id).orderBy('created_at').execute()

describe('link de troca de senha gerado pelo admin', () => {
  it('vale 24 horas, fica na auditoria e avisa a pessoa no sino (AM-004)', async () => {
    const membro = await criarPessoa(banco)
    const { resposta } = await gerarLink(membro.id)
    expect(resposta.statusCode).toBe(201)
    const horas = (new Date(resposta.json().expiraEm).getTime() - Date.now()) / 3_600_000
    expect(horas).toBeGreaterThan(23.99)
    expect(horas).toBeLessThanOrEqual(24)

    const auditoria = await dono.selectFrom('auditoria').select(['acao', 'ator_id']).where('tabela', '=', 'trocas_senha').where('ator_id', '=', admin.id).execute()
    expect(auditoria).toContainEqual({ acao: 'insert', ator_id: admin.id })
    const [aviso] = await avisosDe(membro.id)
    expect(aviso?.tipo).toBe('link_troca_senha')
    expect(aviso?.texto).toMatch(/^O admin gerou um link para trocar a sua senha em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\./)
  })

  it('usar o link troca a senha, derruba todas as sessões e avisa de novo (AM-002, AM-004)', async () => {
    const membro = await criarPessoa(banco)
    const antiga = await entrar(app, membro.email)
    const { token } = await gerarLink(membro.id)
    expect((await app.inject({ method: 'GET', url: `/api/troca-senha/${token}` })).json()).toEqual({ email: membro.email })

    expect((await usarLink(token)).statusCode).toBe(204)
    expect((await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie: antiga.cookie } })).statusCode).toBe(401)
    expect((await entrar(app, membro.email, SENHA)).resposta.statusCode).toBe(401)
    expect((await entrar(app, membro.email, NOVA)).resposta.statusCode).toBe(200)
    const avisos = await avisosDe(membro.id)
    expect(avisos.at(-1)?.texto).toMatch(/^Sua senha foi trocada por um link gerado pelo admin em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\.$/)
  })

  it('conta com segundo fator ainda pede o código depois da troca (AM-004)', async () => {
    const membro = await criarPessoa(banco)
    await ligarSegundoFator(app, (await entrar(app, membro.email)).cookie)
    const { token } = await gerarLink(membro.id)
    await usarLink(token)
    expect((await entrar(app, membro.email, NOVA)).resposta.json()).toEqual({ segundoFator: true })
  })

  it('segundo uso e link vencido são recusados (AM-003)', async () => {
    const membro = await criarPessoa(banco)
    const { token } = await gerarLink(membro.id)
    expect((await usarLink(token)).statusCode).toBe(204)
    expect((await usarLink(token, 'mais uma senha de teste longa')).statusCode).toBe(404)

    const outro = await criarPessoa(banco)
    const vencido = await gerarLink(outro.id)
    await sql`UPDATE trocas_senha SET created_at = now() - interval '2 days', expira_em = now() - interval '1 day' WHERE usuario_id = ${outro.id}`.execute(banco)
    expect((await app.inject({ method: 'GET', url: `/api/troca-senha/${vencido.token}` })).json().codigo).toBe('link_invalido')
  })

  it('recusa senha vazada sem gastar o link', async () => {
    const membro = await criarPessoa(banco)
    const { token } = await gerarLink(membro.id)
    expect((await usarLink(token, SENHA_VAZADA)).statusCode).toBe(400)
    expect((await usarLink(token)).statusCode).toBe(204)
  })

  it('pessoa que não existe responde como sem acesso', async () => {
    const { resposta } = await gerarLink('01900000-0000-7000-8000-000000000000')
    expect(resposta.statusCode).toBe(404)
  })
})

describe('a pessoa troca a própria senha', () => {
  it('pede a senha atual (AM-006)', async () => {
    const membro = await criarPessoa(banco)
    const { cookie } = await entrar(app, membro.email)
    const r = await app.inject({ method: 'POST', url: '/api/eu/senha', headers: { ...comOrigem, cookie }, payload: { senhaAtual: 'senha errada de teste', senhaNova: NOVA } })
    expect(r.statusCode).toBe(400)
    expect(r.json().codigo).toBe('senha_incorreta')
  })

  it('a sessão antiga recebe 401 e a atual continua (AM-002)', async () => {
    const membro = await criarPessoa(banco)
    const outra = await entrar(app, membro.email)
    const atual = await entrar(app, membro.email)
    const r = await app.inject({ method: 'POST', url: '/api/eu/senha', headers: { ...comOrigem, cookie: atual.cookie }, payload: { senhaAtual: SENHA, senhaNova: NOVA } })
    expect(r.statusCode).toBe(204)
    expect((await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie: outra.cookie } })).statusCode).toBe(401)
    const cookieNovo = [r.headers['set-cookie']].flat()[0]?.split(';')[0] ?? atual.cookie
    expect((await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie: cookieNovo } })).statusCode).toBe(200)
  })

  it('recusa senha nova vazada', async () => {
    const membro = await criarPessoa(banco)
    const { cookie } = await entrar(app, membro.email)
    const r = await app.inject({ method: 'POST', url: '/api/eu/senha', headers: { ...comOrigem, cookie }, payload: { senhaAtual: SENHA, senhaNova: SENHA_VAZADA } })
    expect(r.json().campos).toEqual([{ campo: 'senhaNova', mensagem: 'Esta senha já apareceu em vazamentos. Escolha outra.' }])
  })
})
