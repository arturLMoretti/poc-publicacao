// Limite de tentativas em memória (AM-001).
import { describe, expect, it } from 'vitest'
import { LimiteTentativas } from '../src/autenticacao/limite.ts'

const barrado = () => new Error('barrado')
const falha = () => Promise.reject(new Error('falhou'))

describe('LimiteTentativas', () => {
  it('depois de 5 falhas barra a 6ª tentativa, mesmo que ela fosse dar certo', async () => {
    const limite = new LimiteTentativas()
    for (let i = 0; i < 5; i++) await expect(limite.tentar(['a', 'b'], falha, barrado)).rejects.toThrow('falhou')
    await expect(limite.tentar(['a', 'b'], async () => 'ok', barrado)).rejects.toThrow('barrado')
  })

  it('tentativa certa não conta', async () => {
    const limite = new LimiteTentativas({ maximo: 1 })
    for (let i = 0; i < 3; i++) expect(await limite.tentar(['a'], async () => i, barrado)).toBe(i)
  })

  it('basta uma chave passar do limite para barrar', () => {
    const limite = new LimiteTentativas({ maximo: 1 })
    limite.registrarFalha(['email:x', 'endereco:1'])
    expect(limite.bloqueado(['email:y', 'endereco:1'])).toBe(true)
    expect(limite.bloqueado(['email:y', 'endereco:2'])).toBe(false)
  })

  it('libera de novo depois da janela', () => {
    let agora = 0
    const limite = new LimiteTentativas({ maximo: 1, janela: 1000, agora: () => agora })
    limite.registrarFalha(['a'])
    expect(limite.bloqueado(['a'])).toBe(true)
    agora = 1000
    expect(limite.bloqueado(['a'])).toBe(false)
  })

  it('esquecer devolve as tentativas da chave', () => {
    const limite = new LimiteTentativas({ maximo: 1 })
    limite.registrarFalha(['a'])
    limite.esquecer('a')
    expect(limite.bloqueado(['a'])).toBe(false)
  })

  it('limpa as chaves vencidas quando a lista cresce, sem perder as recentes', () => {
    let agora = 0
    const limite = new LimiteTentativas({ maximo: 1, janela: 10, agora: () => agora })
    for (let i = 0; i <= 10_000; i++) limite.registrarFalha([`k${i}`])
    agora = 20
    limite.registrarFalha(['nova'])
    limite.registrarFalha(['outra'])
    expect(limite.bloqueado(['k0'])).toBe(false)
    expect(limite.bloqueado(['nova'])).toBe(true)
  })
})
