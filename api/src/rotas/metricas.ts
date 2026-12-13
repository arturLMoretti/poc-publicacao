// Métricas de uso sem cookie (ADR-008; fluxos, Analytics): painel da revista, a pergunta de transparência ao autor
// e os eventos que a página pública do registro manda ao copiar uma citação ou compartilhar o endereço.
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { id } from '@poc/compartilhado/contas.ts'
import { consultaMetricas, eventoPublico, painelMetricas, pedidoTransparencia } from '@poc/compartilhado/metricas.ts'
import { sigla } from '@poc/compartilhado/revistas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { LimiteTentativas } from '../autenticacao/limite.ts'
import { exigirEditorDaRevista, exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { contarNoRegistro } from '../metricas/contar.ts'
import { lerMetricas } from '../metricas/painel.ts'
import { responderTransparencia } from '../metricas/transparencia.ts'

const tags = ['métricas']
const UMA_HORA = 60 * 60 * 1000

export function rotasMetricas(ctx: ContextoApi): FastifyPluginAsyncZod {
  // Teto por endereço para os eventos da página pública: só na memória, com o endereço guardado como hash.
  const limite = new LimiteTentativas({ maximo: 60, janela: UMA_HORA })
  return async (app) => {
    app.get('/api/revistas/:sigla/metricas', {
      schema: { summary: 'Métricas agregadas da revista nos últimos dias (editor da revista ou admin)', tags, params: z.object({ sigla }), querystring: consultaMetricas, response: { 200: painelMetricas } },
    }, async (pedido, resposta) => {
      const revistaId = await revistaComMetricas(ctx, pedido, resposta, pedido.params.sigla)
      return lerMetricas(ctx.banco, revistaId, pedido.query.dias)
    })

    app.post('/api/manuscritos/:id/transparencia', {
      schema: { summary: 'Resposta do autor à pergunta de transparência, uma vez por manuscrito publicado ou recusado', tags, params: z.object({ id }), body: pedidoTransparencia, response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => responderTransparencia(trx, usuario, pedido.params.id, pedido.body.resposta))
      return resposta.status(204).send(null)
    })

    app.post('/api/publico/metricas', {
      schema: { summary: 'Soma 1 ao copiar uma citação ou compartilhar o registro, a partir da página pública', tags: ['páginas públicas'], body: eventoPublico, response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      // Acima do teto o pedido é aceito e não conta: a página não tem o que fazer com um erro.
      const chave = [`metricas:${pedido.ip}`]
      if (!limite.bloqueado(chave)) {
        limite.registrarFalha(chave)
        const { evento, registro, detalhe } = pedido.body
        await contarNoRegistro(ctx.banco, registro, { tipo: evento, detalhe })
      }
      return resposta.status(204).send(null)
    })
  }
}

// Matriz do TRD, "Ver métricas agregadas": editor da própria revista ou admin, os dois com segundo fator.
async function revistaComMetricas(ctx: ContextoApi, pedido: FastifyRequest, resposta: FastifyReply, siglaPedida: string) {
  const usuario = await exigirUsuario(ctx, pedido, resposta)
  if (usuario.papel !== 'admin') return (await exigirEditorDaRevista(ctx, pedido, resposta, siglaPedida)).revistaId
  if (!usuario.segundoFatorAtivo) throw new ErroApi('segundo_fator_obrigatorio')
  const revista = await ctx.banco.selectFrom('revistas').select('id').where('sigla', '=', siglaPedida).executeTakeFirst()
  if (!revista) throw new ErroApi('sem_acesso')
  return revista.id
}
