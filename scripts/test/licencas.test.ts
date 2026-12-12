import { describe, expect, it } from 'vitest'
// @ts-expect-error o script é JavaScript puro, sem tipos
import { licencaPermitida } from '../licencas.mjs'

describe('licenças permitidas (CLAUDE.md, seção Stack)', () => {
  it('aceita as licenças da lista', () => {
    for (const licenca of ['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'PostgreSQL']) {
      expect(licencaPermitida(licenca)).toBe(true)
    }
  })

  it('recusa as copyleft e a falta de licença', () => {
    for (const licenca of ['GPL-3.0', 'LGPL-2.1', 'MPL-2.0', 'AGPL-3.0', '', undefined, { type: 'MIT' }]) {
      expect(licencaPermitida(licenca)).toBe(false)
    }
  })

  it('com OR basta uma permitida; com AND precisam ser todas', () => {
    expect(licencaPermitida('(MIT OR GPL-3.0)')).toBe(true)
    expect(licencaPermitida('(MIT AND GPL-3.0)')).toBe(false)
    expect(licencaPermitida('(MIT AND Apache-2.0)')).toBe(true)
  })
})
