// Publicar, lista do início, uma publicação e metadados do depósito (RF-018, RF-019, RF-020, RF-022; FL-009).
// Publicar é do editor da revista que não é autor; a lista é de quem tem conta; uma publicação é aberta a todos.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { id } from '@poc/compartilhado/contas.ts'
import { metadadosDeposito, paginaPublicacoes, publicacao, sufixoRegistro } from '@poc/compartilhado/publicacoes.ts'
import { sigla } from '@poc/compartilhado/revistas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirEditorDaRevista, exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { lerPublicacao, listarPublicacoes, metadadosDaRevista } from '../publicacao/leitura.ts'
import { publicar } from '../publicacao/publicar.ts'

const tags = ['publicação']
export const consultaPagina = z.object({ pagina: z.coerce.number().int().min(1).max(10_000).default(1) })

export function rotasPublicacoes(ctx: ContextoApi): FastifyPluginAsyncZod {
  const ler = async (sufixo: string) => {
    const lida = await lerPublicacao(ctx.banco, sufixo, ctx.origemApp)
    if (!lida) throw new ErroApi('sem_acesso')
    return lida
  }

  return async (app) => {
    app.post('/api/manuscritos/:id/publicar', {
      schema: { summary: 'Publica a versão aceita e emite o registro REQ (editor)', tags, params: z.object({ id }), response: { 201: publicacao } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const sufixo = await emTransacao(ctx.banco, usuario.id, (trx) => publicar(trx, usuario, pedido.params.id))
      ctx.paginas.limpar()
      return resposta.status(201).send(await ler(sufixo))
    })

    app.get('/api/publicacoes', {
      schema: { summary: 'Publicações de todas as revistas, da mais nova para a mais antiga (membros)', tags, querystring: consultaPagina, response: { 200: paginaPublicacoes } },
    }, async (pedido, resposta) => {
      await exigirUsuario(ctx, pedido, resposta)
      return listarPublicacoes(ctx.banco, pedido.query.pagina)
    })

    app.get('/api/publicacoes/:sufixo', {
      schema: { summary: 'Uma publicação pelo registro, como 2026.00042 (aberta a todos)', tags, params: z.object({ sufixo: sufixoRegistro }), response: { 200: publicacao } },
    }, async (pedido) => ler(pedido.params.sufixo))

    app.get('/api/revistas/:sigla/metadados', {
      schema: { summary: 'Arquivo com os metadados de depósito de todas as publicações da revista (editores)', tags, params: z.object({ sigla }), response: { 200: z.array(metadadosDeposito) } },
    }, async (pedido, resposta) => {
      const { revistaId } = await exigirEditorDaRevista(ctx, pedido, resposta, pedido.params.sigla)
      resposta.header('content-disposition', `attachment; filename="metadados-${pedido.params.sigla}.json"`)
      return metadadosDaRevista(ctx.banco, revistaId, ctx.origemApp)
    })
  }
}
