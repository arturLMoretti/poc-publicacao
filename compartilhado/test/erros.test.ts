import { describe, expect, it } from 'vitest'
import { codigosErro, mensagensErro, respostaErro } from '../src/erros.ts'

describe('respostaErro', () => {
  it('todo código tem mensagem em português', () => {
    // eslint-disable-next-line security/detect-object-injection -- codigo vem da lista fechada codigosErro
    for (const codigo of codigosErro) expect(mensagensErro[codigo].length).toBeGreaterThan(5)
  })

  it('aceita a lista de campos e recusa código desconhecido', () => {
    expect(respostaErro.safeParse({ codigo: 'entrada_invalida', mensagem: 'x', campos: [{ campo: 'titulo', mensagem: 'y' }] }).success).toBe(true)
    expect(respostaErro.safeParse({ codigo: 'outro', mensagem: 'x' }).success).toBe(false)
  })
})
