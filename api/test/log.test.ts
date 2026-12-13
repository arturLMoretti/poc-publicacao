// Logs sem dado pessoal, cookie, token ou texto (AM-022, TRD §8).
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { resumoDoErro } from '../src/erros.ts'
import { bancoDeTeste, capturarLogs, ORIGEM, servidorDeTeste } from './ajudantes.ts'

describe('logs da API', () => {
  it('não levam cookie, token da query, e-mail nem texto do corpo', async () => {
    const banco = bancoDeTeste()
    const logs = capturarLogs()
    const app = await servidorDeTeste(banco, logs.destino)
    app.post('/api/teste/log', { schema: { body: z.object({ email: z.email(), texto: z.string() }) } }, async (pedido) => {
      pedido.log.info({ corpo: pedido.body }, 'corpo recebido')
      throw new Error(`falha com ${pedido.body.email}`)
    })
    await app.ready()

    await app.inject({
      method: 'POST',
      url: '/api/teste/log?token=segredo-da-query',
      headers: { origin: ORIGEM, 'content-type': 'application/json', cookie: '__Host-sessao=valor-do-cookie', authorization: 'Bearer abc' },
      payload: { email: 'autora@exemplo.org', texto: 'Trecho sigiloso do manuscrito' },
    })
    await app.close()
    await banco.destroy()

    const texto = logs.texto()
    expect(texto).toContain('/api/teste/log') // a rota aparece pelo modelo
    for (const proibido of ['segredo-da-query', 'valor-do-cookie', 'Bearer abc', 'autora@exemplo.org', 'Trecho sigiloso']) {
      expect(texto).not.toContain(proibido)
    }
  })

  it('o resumo de um erro leva só o código e o nome, sem mensagem, pilha nem detalhe do banco', () => {
    // Como um erro de chave duplicada do PostgreSQL, que traz o valor gravado na mensagem e no detalhe.
    const erro = Object.assign(new Error('duplicate key value: autora@exemplo.org'), { code: '23505', detail: 'Key (email)=(autora@exemplo.org) already exists.' })
    expect(resumoDoErro(erro)).toEqual({ codigoErro: '23505', nomeErro: 'Error' })
    expect(JSON.stringify(resumoDoErro(erro))).not.toContain('autora@exemplo.org')
    expect(resumoDoErro('texto solto')).toEqual({ codigoErro: 'sem_codigo', nomeErro: 'string' })
  })
})
