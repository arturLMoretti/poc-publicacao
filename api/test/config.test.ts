import { describe, expect, it } from 'vitest'
import { lerConfig } from '../src/config.ts'
import { PASTA_EXPORTACOES_PADRAO } from '../src/conta/exportacao.ts'

describe('lerConfig', () => {
  it('usa os padrões e converte a porta', () => {
    const segredo = 'k'.repeat(32)
    const c = lerConfig({ DATABASE_URL: 'postgres://x@y/z', ORIGEM_APP: 'https://192.0.2.10', PORTA: '8080', SEGREDO_AUTH: segredo })
    expect(c).toEqual({ DATABASE_URL: 'postgres://x@y/z', ORIGEM_APP: 'https://192.0.2.10', PORTA: 8080, NIVEL_LOG: 'info', SEGREDO_AUTH: segredo, PASTA_EXPORTACOES: PASTA_EXPORTACOES_PADRAO })
  })

  it('diz o que falta, sem mostrar valores', () => {
    expect(() => lerConfig({ ORIGEM_APP: 'não é endereço', SEGREDO_AUTH: 'curto' })).toThrow('Configuração inválida: DATABASE_URL, ORIGEM_APP, SEGREDO_AUTH')
  })
})
