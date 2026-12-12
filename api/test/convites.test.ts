// Convites de entrada (FL-014; AM-003, AM-007).
import { sql } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  adminLogado, bancoDeTeste, comOrigem, cookiesDe, criarPessoa, emailNovo, entrar, ORIGEM, SENHA, SENHA_VAZADA, servidorDeTeste,
} from './ajudantes.ts'

const banco = bancoDeTeste()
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
})

async function convidar(email = emailNovo('convidada'), papel?: 'membro' | 'admin') {
  const r = await app.inject({ method: 'POST', url: '/api/convites', headers: { ...comOrigem, cookie: admin.cookie }, payload: { email, papel } })
  return { resposta: r, email, token: String(r.json().link).split('/convite/')[1] ?? '' }
}

const aceitar = (token: string, payload: object) => app.inject({ method: 'POST', url: `/api/convites/aberto/${token}`, headers: comOrigem, payload })

describe('admin gera o convite', () => {
  it('devolve o link de uso único, válido por 7 dias', async () => {
    const { resposta, token } = await convidar()
    expect(resposta.statusCode).toBe(201)
    const { link, expiraEm } = resposta.json()
    expect(link).toBe(`${ORIGEM}/convite/${token}`)
    expect(token).toMatch(/^[\w-]{43}$/)
    const dias = (new Date(expiraEm).getTime() - Date.now()) / 86_400_000
    expect(dias).toBeGreaterThan(6.99)
    expect(dias).toBeLessThanOrEqual(7)
  })

  it('lista os convites abertos e cancela um', async () => {
    const { email } = await convidar()
    const lista = await app.inject({ method: 'GET', url: '/api/convites', headers: { cookie: admin.cookie } })
    const achado = lista.json().find((c: { email: string }) => c.email === email)
    expect(achado).toMatchObject({ email, papel: 'membro' })

    const cancelar = () => app.inject({ method: 'DELETE', url: `/api/convites/${achado.id}`, headers: { ...comOrigem, cookie: admin.cookie } })
    expect((await cancelar()).statusCode).toBe(204)
    expect((await cancelar()).statusCode).toBe(404)
  })

  it('convite novo para o mesmo e-mail invalida o anterior', async () => {
    const email = emailNovo()
    const primeiro = await convidar(email)
    await convidar(email)
    expect((await app.inject({ method: 'GET', url: `/api/convites/aberto/${primeiro.token}` })).statusCode).toBe(404)
  })

  it('recusa convidar quem já é membro', async () => {
    const { email } = await criarPessoa(banco)
    const r = await app.inject({ method: 'POST', url: '/api/convites', headers: { ...comOrigem, cookie: admin.cookie }, payload: { email } })
    expect(r.statusCode).toBe(400)
    expect(r.json().campos).toEqual([{ campo: 'email', mensagem: 'Esta pessoa já é membro.' }])
  })

  it('membro comum não gera, não lista e não cancela convite', async () => {
    const membro = await criarPessoa(banco)
    const { cookie } = await entrar(app, membro.email)
    const pedidos = [
      app.inject({ method: 'POST', url: '/api/convites', headers: { ...comOrigem, cookie }, payload: { email: emailNovo() } }),
      app.inject({ method: 'GET', url: '/api/convites', headers: { cookie } }),
      app.inject({ method: 'DELETE', url: '/api/convites/01900000-0000-7000-8000-000000000000', headers: { ...comOrigem, cookie } }),
    ]
    for (const r of await Promise.all(pedidos)) expect(r.statusCode).toBe(404)
  })
})

describe('a pessoa aceita o convite', () => {
  it('cria a conta com o papel do convite e já entra', async () => {
    const { email, token } = await convidar(emailNovo(), 'admin')
    expect((await app.inject({ method: 'GET', url: `/api/convites/aberto/${token}` })).json()).toEqual({ email })

    const r = await aceitar(token, { nome: 'Nova Pessoa Fictícia', senha: SENHA })
    expect(r.statusCode).toBe(201)
    const eu = await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie: cookiesDe(r.headers['set-cookie']) } })
    expect(eu.json()).toMatchObject({ email, nome: 'Nova Pessoa Fictícia', papel: 'admin', segundoFatorAtivo: false, precisaSegundoFator: true })
  })

  it('o segundo uso do link é recusado com a mesma mensagem de link inválido (AM-003, AM-007)', async () => {
    const { token } = await convidar()
    expect((await aceitar(token, { nome: 'Pessoa Um', senha: SENHA })).statusCode).toBe(201)
    const segunda = await aceitar(token, { nome: 'Pessoa Dois', senha: SENHA })
    const nunca = await aceitar('x'.repeat(43), { nome: 'Pessoa Três', senha: SENHA })
    expect(segunda.statusCode).toBe(404)
    expect(segunda.json()).toEqual({ codigo: 'link_invalido', mensagem: 'Este link é inválido ou venceu. Peça outro ao admin.' })
    expect(nunca.body).toBe(segunda.body)
  })

  it('link vencido é recusado (AM-003)', async () => {
    const { email, token } = await convidar()
    await sql`UPDATE convites_entrada SET created_at = now() - interval '8 days', expira_em = now() - interval '1 day' WHERE email = ${email}`.execute(banco)
    expect((await app.inject({ method: 'GET', url: `/api/convites/aberto/${token}` })).statusCode).toBe(404)
    expect((await aceitar(token, { nome: 'Pessoa Atrasada', senha: SENHA })).statusCode).toBe(404)
  })

  it('recusa senha curta e senha vazada, e o link continua valendo', async () => {
    const { token } = await convidar()
    const curta = await aceitar(token, { nome: 'Pessoa', senha: 'curta' })
    expect(curta.json().campos).toEqual([{ campo: 'senha', mensagem: 'Use pelo menos 12 caracteres.' }])
    const vazada = await aceitar(token, { nome: 'Pessoa', senha: SENHA_VAZADA })
    expect(vazada.statusCode).toBe(400)
    expect(vazada.json().campos).toEqual([{ campo: 'senha', mensagem: 'Esta senha já apareceu em vazamentos. Escolha outra.' }])
    expect((await aceitar(token, { nome: 'Pessoa', senha: SENHA })).statusCode).toBe(201)
  })

  it('link com formato errado é entrada inválida', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/convites/aberto/curto' })).statusCode).toBe(400)
  })
})

describe('tokens fora do banco (AM-003)', () => {
  it('nenhuma coluna guarda o token do convite ou da troca de senha em claro', async () => {
    const convite = await convidar()
    const membro = await criarPessoa(banco)
    const troca = await app.inject({ method: 'POST', url: `/api/pessoas/${membro.id}/troca-senha`, headers: { ...comOrigem, cookie: admin.cookie } })
    const tokenTroca = String(troca.json().link).split('/troca-senha/')[1] ?? ''
    for (const tabela of ['convites_entrada', 'trocas_senha', 'verificacoes'] as const) {
      const linhas = JSON.stringify(await banco.selectFrom(tabela).selectAll().execute())
      expect(linhas).not.toContain(convite.token)
      expect(linhas).not.toContain(tokenTroca)
    }
  })
})
