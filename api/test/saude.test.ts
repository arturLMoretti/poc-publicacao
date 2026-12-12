// Checagem de vida da API e do banco (TRD §7, §8).
import { describe, expect, it } from 'vitest'
import { criarBanco } from '../src/banco.ts'
import { bancoDeTeste, servidorDeTeste } from './ajudantes.ts'

describe('GET /api/saude', () => {
  it('responde ok quando o banco responde', async () => {
    const banco = bancoDeTeste()
    const app = await servidorDeTeste(banco)
    const r = await app.inject({ method: 'GET', url: '/api/saude' })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ ok: true })
    await app.close()
    await banco.destroy()
  })

  it('responde erro interno quando o banco não responde', async () => {
    const banco = criarBanco('postgres://ninguem:errada@127.0.0.1:1/nenhum')
    const app = await servidorDeTeste(banco)
    const r = await app.inject({ method: 'GET', url: '/api/saude' })
    expect(r.statusCode).toBe(500)
    expect(r.json().codigo).toBe('erro_interno')
    await app.close()
    await banco.destroy()
  })
})
