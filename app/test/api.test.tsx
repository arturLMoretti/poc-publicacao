// Pedidos à API: o erro vira mensagem em português, campo a campo quando a API diz quais.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { erro, simularApi } from './api-falsa'

describe('pedir', () => {
  it('confere a resposta pelo esquema', async () => {
    simularApi({ 'GET /x': { corpo: { a: 1 } } })
    await expect(pedir(z.object({ a: z.number() }), 'GET', '/x')).resolves.toEqual({ a: 1 })
  })

  it('resposta de erro fora do formato vira erro interno', async () => {
    simularApi({ 'GET /x': { status: 502, corpo: '<html>' } })
    const falha = await pedir(z.null(), 'GET', '/x').catch((e: unknown) => e)
    expect(falha).toBeInstanceOf(ErroDaApi)
    expect(mensagemDeErro(falha)).toEqual(['Algo deu errado. Tente de novo em instantes.'])
  })
})

describe('mensagemDeErro', () => {
  it('usa as mensagens dos campos quando houver', () => {
    const e = new ErroDaApi(400, erro('entrada_invalida', 'Confira os campos indicados.', [{ campo: 'email', mensagem: 'Confira o e-mail.' }]) as never)
    expect(mensagemDeErro(e)).toEqual(['Confira o e-mail.'])
  })

  it('erro que não veio da API (rede) vira erro interno', () => {
    expect(mensagemDeErro(new TypeError('Failed to fetch'))).toEqual(['Algo deu errado. Tente de novo em instantes.'])
  })
})
