// Segunda rodada (RF-013, RF-014, RF-015, RF-027; FL-003, FL-013): a carta de resposta do autor, o reenvio que cria a
// nova versão e abre a rodada seguinte, a leitura da carta enviada e a marca de atendimento do revisor.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { cartaEmEdicao, cartaEnviada, meuParecerConferido, pedidoAtendimento, pedidoCarta, pedidoReenvio } from '@poc/compartilhado/carta.ts'
import { id } from '@poc/compartilhado/contas.ts'
import { manuscrito } from '@poc/compartilhado/manuscritos.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { lerManuscrito } from '../manuscritos/leitura.ts'
import { lerCarta, lerCartas, reenviar, salvarCarta } from '../revisao/carta.ts'
import { lerParecer, marcarAtendimento } from '../revisao/parecer.ts'

const params = z.object({ id })
const tags = ['segunda rodada']

export function rotasCarta(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/manuscritos/:id/carta', {
      schema: { summary: 'A carta de resposta em edição, com os pontos e os avisos (autor, depois de pedida a revisão)', tags, params, response: { 200: cartaEmEdicao } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerCarta(ctx.banco, usuario, pedido.params.id)
    })

    app.put('/api/manuscritos/:id/carta', {
      schema: { summary: 'Guarda o texto da nova versão e as respostas aos pontos (autor)', tags, params, body: pedidoCarta, response: { 200: cartaEmEdicao } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => salvarCarta(trx, usuario, pedido.params.id, pedido.body))
      return lerCarta(ctx.banco, usuario, pedido.params.id)
    })

    app.post('/api/manuscritos/:id/versoes', {
      schema: { summary: 'Reenvia: cria a nova versão, envia a carta e abre a rodada seguinte (autor)', tags, params, body: pedidoReenvio, response: { 201: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => reenviar(trx, usuario, pedido.params.id, pedido.body))
      return resposta.status(201).send(await lerManuscrito(ctx.banco, usuario, pedido.params.id))
    })

    app.get('/api/manuscritos/:id/cartas', {
      schema: { summary: 'Cartas de resposta enviadas (autor e editor; o revisor da rodada seguinte vê só os pontos dele)', tags, params, response: { 200: z.array(cartaEnviada) } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerCartas(ctx.banco, usuario, pedido.params.id)
    })

    app.put('/api/manuscritos/:id/parecer/atendimentos/:numero', {
      schema: {
        summary: 'Marca o atendimento de um ponto da rodada anterior (revisor, antes da entrega)',
        tags,
        params: params.extend({ numero: z.coerce.number().int().min(1).max(100000) }),
        body: pedidoAtendimento,
        response: { 200: meuParecerConferido },
      },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => marcarAtendimento(trx, usuario, pedido.params.id, { numero: pedido.params.numero, marca: pedido.body.marca }))
      return lerParecer(ctx.banco, usuario, pedido.params.id)
    })
  }
}
