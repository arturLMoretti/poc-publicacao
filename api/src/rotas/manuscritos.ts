// Manuscritos (RF-001, RF-002, RF-003, RF-005, RF-006; FL-001, FL-002). Qualquer membro começa um manuscrito numa
// revista ativa; só quem escreve muda o rascunho e envia; autor, editor da revista e revisor leem com o que lhes cabe.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { id } from '@poc/compartilhado/contas.ts'
import { manuscrito, manuscritoResumo, pedidoNovoManuscrito, pedidoSubmeter, rascunho, versao } from '@poc/compartilhado/manuscritos.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { lerManuscrito, lerVersao, listarMeus } from '../manuscritos/leitura.ts'
import { criarRascunho, salvarRascunho } from '../manuscritos/rascunho.ts'
import { submeter } from '../manuscritos/submissao.ts'

const params = z.object({ id })
const tags = ['manuscritos']

export function rotasManuscritos(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/manuscritos', {
      schema: { summary: 'Meus manuscritos, rascunhos incluídos', tags, response: { 200: z.array(manuscritoResumo) } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return listarMeus(ctx.banco, usuario)
    })

    app.post('/api/manuscritos', {
      schema: { summary: 'Começa um manuscrito em rascunho numa revista ativa', tags, body: pedidoNovoManuscrito, response: { 201: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const novo = await emTransacao(ctx.banco, usuario.id, (trx) => criarRascunho(trx, usuario, pedido.body))
      return resposta.status(201).send(await lerManuscrito(ctx.banco, usuario, novo))
    })

    app.get('/api/manuscritos/:id', {
      schema: { summary: 'Um manuscrito: etapa, versões e linha do tempo do papel de quem pede', tags, params, response: { 200: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerManuscrito(ctx.banco, usuario, pedido.params.id)
    })

    app.put('/api/manuscritos/:id/rascunho', {
      schema: { summary: 'Guarda o rascunho (só quem escreve, antes do envio)', tags, params, body: rascunho, response: { 200: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => salvarRascunho(trx, usuario, pedido.params.id, pedido.body))
      return lerManuscrito(ctx.banco, usuario, pedido.params.id)
    })

    app.post('/api/manuscritos/:id/submeter', {
      schema: { summary: 'Envia o rascunho: cria a V1 e passa a Submetido', tags, params, body: pedidoSubmeter, response: { 200: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => submeter(trx, usuario, pedido.params.id))
      return lerManuscrito(ctx.banco, usuario, pedido.params.id)
    })

    app.get('/api/manuscritos/:id/versoes/:numero', {
      schema: {
        summary: 'Uma versão fixa do manuscrito',
        tags,
        params: params.extend({ numero: z.coerce.number().int().min(1).max(1000) }),
        response: { 200: versao },
      },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerVersao(ctx.banco, usuario, pedido.params.id, pedido.params.numero)
    })
  }
}
