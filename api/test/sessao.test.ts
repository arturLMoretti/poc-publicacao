// Entrar e sair (AM-001, AM-002, AM-007; decisão 3: sem IP nem navegador na sessão).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { bancoDeTeste, comOrigem, cookiesDe, criarPessoa, emailNovo, entrar, servidorDeTeste } from './ajudantes.ts'

const banco = bancoDeTeste()
let app: FastifyInstance

beforeAll(async () => {
  app = await servidorDeTeste(banco)
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await banco.destroy()
})

describe('entrar', () => {
  it('cria a sessão com cookie __Host-, HttpOnly, Secure, SameSite=Lax e sem Domain (AM-002)', async () => {
    const { email } = await criarPessoa(banco)
    const { resposta } = await entrar(app, email)
    expect(resposta.statusCode).toBe(200)
    expect(resposta.json()).toEqual({ segundoFator: false })
    const [cookie] = [resposta.headers['set-cookie']].flat()
    expect(cookie).toMatch(/^__Host-req\.session_token=/)
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Path=/')
    expect(cookie).toContain('Max-Age=604800')
    expect(cookie).not.toMatch(/Domain=/i)
  })

  it('cada login cria uma sessão nova, sem IP nem navegador (decisão 3)', async () => {
    const { id, email } = await criarPessoa(banco)
    const um = await entrar(app, email)
    const dois = await entrar(app, email)
    expect(um.cookie).not.toBe(dois.cookie)
    const sessoes = await banco.selectFrom('sessoes').select(['ip', 'navegador']).where('usuario_id', '=', id).execute()
    expect(sessoes).toEqual([{ ip: null, navegador: null }, { ip: null, navegador: null }])
  })

  it('senha errada e e-mail que não existe têm a mesma resposta (AM-001, AM-007)', async () => {
    const { email } = await criarPessoa(banco)
    const errada = await app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email, senha: 'senha errada de teste' } })
    const inexistente = await app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email: emailNovo(), senha: 'senha errada de teste' } })
    expect(errada.statusCode).toBe(401)
    expect(inexistente.statusCode).toBe(401)
    expect(errada.json()).toEqual({ codigo: 'credenciais_invalidas', mensagem: 'E-mail ou senha incorretos.' })
    expect(inexistente.body).toBe(errada.body)
  })

  it('a 6ª tentativa com o mesmo e-mail recebe 429 (AM-001)', async () => {
    const { email } = await criarPessoa(banco)
    const tentar = () => app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email, senha: 'senha errada de teste' }, remoteAddress: '198.51.100.1' })
    for (let i = 0; i < 5; i++) expect((await tentar()).statusCode).toBe(401)
    const sexta = await tentar()
    expect(sexta.statusCode).toBe(429)
    expect(sexta.json().codigo).toBe('muitas_tentativas')
    // Mesmo a senha certa espera a janela passar.
    const certa = await app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email, senha: 'uma senha de teste bem longa' }, remoteAddress: '198.51.100.2' })
    expect(certa.statusCode).toBe(429)
  })

  it('a 6ª tentativa do mesmo endereço com e-mails diferentes recebe 429 (AM-001)', async () => {
    const tentar = () => app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email: emailNovo(), senha: 'senha errada de teste' }, remoteAddress: '198.51.100.9' })
    for (let i = 0; i < 5; i++) expect((await tentar()).statusCode).toBe(401)
    expect((await tentar()).statusCode).toBe(429)
  })

  it('pede e-mail e senha preenchidos', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email: 'nao-e-email', senha: '' } })
    expect(r.statusCode).toBe(400)
    expect(r.json().campos.map((c: { campo: string }) => c.campo).sort()).toEqual(['email', 'senha'])
  })
})

describe('quem sou e sair', () => {
  it('sem sessão, /api/eu responde 401', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/eu' })
    expect(r.statusCode).toBe(401)
    expect(r.json().codigo).toBe('nao_autenticado')
  })

  it('com sessão, /api/eu mostra a pessoa; depois de sair, 401', async () => {
    const { id, email } = await criarPessoa(banco)
    const { cookie } = await entrar(app, email)
    const eu = await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie } })
    expect(eu.json()).toEqual({ id, nome: 'Pessoa Fictícia', email, papel: 'membro', segundoFatorAtivo: false, precisaSegundoFator: false })

    const saida = await app.inject({ method: 'DELETE', url: '/api/sessao', headers: { ...comOrigem, cookie } })
    expect(saida.statusCode).toBe(204)
    expect(cookiesDe(saida.headers['set-cookie'], cookie)).toBe('')
    expect((await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie } })).statusCode).toBe(401)
  })

  it('sair sem estar logado também responde 204', async () => {
    const r = await app.inject({ method: 'DELETE', url: '/api/sessao', headers: comOrigem })
    expect(r.statusCode).toBe(204)
  })

  it('conta removida perde o acesso mesmo com sessão aberta', async () => {
    const { id, email } = await criarPessoa(banco)
    const { cookie } = await entrar(app, email)
    await banco.updateTable('usuarios').set({ papel: 'removido', nome: null, email: null, deleted_at: new Date() }).where('id', '=', id).execute()
    expect((await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie } })).statusCode).toBe(401)
  })
})
