import { describe, expect, it } from 'vitest'
import { lerConfig } from '../src/config.ts'

describe('lerConfig', () => {
  it('usa os padrões e converte a porta', () => {
    const c = lerConfig({ DATABASE_URL: 'postgres://x@y/z', ORIGEM_APP: 'https://192.0.2.10', PORTA: '8080' })
    expect(c).toEqual({ DATABASE_URL: 'postgres://x@y/z', ORIGEM_APP: 'https://192.0.2.10', PORTA: 8080, NIVEL_LOG: 'info' })
  })

  it('diz o que falta, sem mostrar valores', () => {
    expect(() => lerConfig({ ORIGEM_APP: 'não é endereço' })).toThrow('Configuração inválida: DATABASE_URL, ORIGEM_APP')
  })
})
