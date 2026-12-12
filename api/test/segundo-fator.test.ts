// Segundo fator com app autenticador (AM-005, AM-006).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  adminLogado, bancoDeTeste, codigoTotp, comOrigem, cookiesDe, criarPessoa, entrar, ligarSegundoFator, SENHA, servidorDeTeste,
} from './ajudantes.ts'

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

const eu = (cookie: string) => app.inject({ method: 'GET', url: '/api/eu', headers: { cookie } }).then((r) => r.json())

describe('ligar o segundo fator', () => {
  it('pede a senha atual (AM-006)', async () => {
    const { email } = await criarPessoa(banco)
    const { cookie } = await entrar(app, email)
    const r = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator', headers: { ...comOrigem, cookie }, payload: { senha: 'senha errada de teste' } })
    expect(r.statusCode).toBe(400)
    expect(r.json().codigo).toBe('senha_incorreta')
    expect((await eu(cookie)).segundoFatorAtivo).toBe(false)
  })

  it('só fica ativo depois do primeiro código certo', async () => {
    const { email } = await criarPessoa(banco)
    const { cookie } = await entrar(app, email)
    const inicio = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator', headers: { ...comOrigem, cookie }, payload: { senha: SENHA } })
    expect(inicio.statusCode).toBe(200)
    const { uri, codigosRecuperacao } = inicio.json()
    expect(uri).toMatch(/^otpauth:\/\/totp\//)
    expect(codigosRecuperacao).toHaveLength(10)
    expect((await eu(cookie)).segundoFatorAtivo).toBe(false)

    const errado = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator/confirmar', headers: { ...comOrigem, cookie }, payload: { codigo: '000000' } })
    expect(errado.statusCode).toBe(400)
    expect(errado.json().codigo).toBe('codigo_invalido')

    const certo = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator/confirmar', headers: { ...comOrigem, cookie }, payload: { codigo: codigoTotp(uri) } })
    expect(certo.statusCode).toBe(204)
    expect((await eu(cookiesDe(certo.headers['set-cookie'], cookie))).segundoFatorAtivo).toBe(true)
  })

  it('não liga de novo quem já tem, para não trocar o segredo do app', async () => {
    const { email } = await criarPessoa(banco)
    const ligado = await ligarSegundoFator(app, (await entrar(app, email)).cookie)
    const r = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator', headers: { ...comOrigem, cookie: ligado.cookie }, payload: { senha: SENHA } })
    expect(r.statusCode).toBe(400)
  })

  it('o segredo e os códigos de recuperação não ficam em claro no banco', async () => {
    const { id, email } = await criarPessoa(banco)
    const { uri, codigosRecuperacao } = await ligarSegundoFator(app, (await entrar(app, email)).cookie)
    const linha = await banco.selectFrom('segundo_fator').selectAll().where('usuario_id', '=', id).executeTakeFirstOrThrow()
    const segredo = new URL(uri).searchParams.get('secret') ?? ''
    expect(JSON.stringify(linha)).not.toContain(segredo)
    for (const codigo of codigosRecuperacao) expect(linha.codigos_recuperacao).not.toContain(codigo)
  })
})

describe('entrar com o segundo fator', () => {
  it('sem o código não há sessão; com o código certo, há', async () => {
    const { email } = await criarPessoa(banco)
    const { uri } = await ligarSegundoFator(app, (await entrar(app, email)).cookie)

    const login = await entrar(app, email)
    expect(login.resposta.json()).toEqual({ segundoFator: true })
    expect((await app.inject({ method: 'GET', url: '/api/eu', headers: { cookie: login.cookie } })).statusCode).toBe(401)

    const errado = await app.inject({ method: 'POST', url: '/api/sessao/segundo-fator', headers: { ...comOrigem, cookie: login.cookie }, payload: { codigo: '000000' } })
    expect(errado.json().codigo).toBe('codigo_invalido')

    const certo = await app.inject({ method: 'POST', url: '/api/sessao/segundo-fator', headers: { ...comOrigem, cookie: login.cookie }, payload: { codigo: codigoTotp(uri, 1) } })
    expect(certo.statusCode).toBe(204)
    expect((await eu(cookiesDe(certo.headers['set-cookie'], login.cookie))).email).toBe(email)
  })

  it('código de recuperação entra uma vez só', async () => {
    const { email } = await criarPessoa(banco)
    const { codigosRecuperacao } = await ligarSegundoFator(app, (await entrar(app, email)).cookie)
    const [codigo = ''] = codigosRecuperacao
    const usar = async () => {
      const login = await entrar(app, email)
      return app.inject({ method: 'POST', url: '/api/sessao/segundo-fator', headers: { ...comOrigem, cookie: login.cookie }, payload: { codigo } })
    }
    expect((await usar()).statusCode).toBe(204)
    const segunda = await usar()
    expect(segunda.statusCode).toBe(400)
    expect(segunda.json().codigo).toBe('codigo_invalido')
  })

  it('código sem o passo de senha antes é recusado', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/sessao/segundo-fator', headers: comOrigem, payload: { codigo: '123456' }, remoteAddress: '203.0.113.50' })
    expect(r.statusCode).toBe(401)
  })
})

describe('segundo fator obrigatório (AM-005)', () => {
  it('admin sem segundo fator é recusado nas rotas de admin e vê que precisa ligar', async () => {
    const { email } = await criarPessoa(banco, { papel: 'admin' })
    const { cookie } = await entrar(app, email)
    expect((await eu(cookie)).precisaSegundoFator).toBe(true)
    for (const url of ['/api/pessoas', '/api/convites']) {
      const r = await app.inject({ method: 'GET', url, headers: { cookie } })
      expect(r.statusCode).toBe(403)
      expect(r.json().codigo).toBe('segundo_fator_obrigatorio')
    }
  })

  it('admin com segundo fator passa', async () => {
    const admin = await adminLogado(app, banco)
    expect((await app.inject({ method: 'GET', url: '/api/pessoas', headers: { cookie: admin.cookie } })).statusCode).toBe(200)
  })

  it('editor de alguma revista também precisa', async () => {
    const { id, email } = await criarPessoa(banco)
    const revista = await banco.insertInto('revistas').values({ nome: 'Revista Fictícia de Teste', sigla: `RT${Date.now() % 100000}` }).returning('id').executeTakeFirstOrThrow()
    await banco.insertInto('editores_revista').values({ revista_id: revista.id, usuario_id: id, adicionado_por: id }).execute()
    expect((await eu((await entrar(app, email)).cookie)).precisaSegundoFator).toBe(true)
  })

  it('membro comum é recusado nas rotas de admin como se não existissem', async () => {
    const { email } = await criarPessoa(banco)
    const { cookie } = await entrar(app, email)
    const r = await app.inject({ method: 'GET', url: '/api/pessoas', headers: { cookie } })
    expect(r.statusCode).toBe(404)
    expect(r.json().codigo).toBe('sem_acesso')
  })
})
