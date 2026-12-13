// Sino de avisos (RF-017): a lista da pessoa logada, a contagem dos não lidos e marcar como lido.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { contagemAvisos, listaAvisos, marcarLidos } from '@poc/compartilhado/avisos.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirUsuario } from '../autenticacao/sessao.ts'
import { lerAvisos, lerNaoLidos, marcarComoLidos } from '../avisos/leitura.ts'
import { emTransacao } from '../banco.ts'

const tags = ['avisos']

export function rotasAvisos(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/avisos', {
      schema: { summary: 'Os avisos mais novos da pessoa logada e quantos ainda não foram lidos', tags, response: { 200: listaAvisos } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerAvisos(ctx.banco, usuario.id)
    })

    app.get('/api/avisos/nao-lidos', {
      schema: { summary: 'Quantos avisos a pessoa logada ainda não leu (número do sino)', tags, response: { 200: contagemAvisos } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerNaoLidos(ctx.banco, usuario.id)
    })

    app.post('/api/avisos/lidos', {
      schema: { summary: 'Marca como lidos os avisos da lista, ou todos os não lidos', tags, body: marcarLidos, response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => marcarComoLidos(trx, usuario.id, pedido.body))
      return resposta.status(204).send(null)
    })
  }
}
