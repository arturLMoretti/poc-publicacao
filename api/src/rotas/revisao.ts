// Triagem, convites de revisão, parecer e decisão (RF-007 a RF-012, RF-016; FL-006 a FL-008, FL-011, FL-012).
// Os convites de revisão ficam em /api/revisoes porque /api/convites já é dos convites de conta (lote 0b).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { meuParecerConferido as meuParecer } from '@poc/compartilhado/carta.ts'
import { id } from '@poc/compartilhado/contas.ts'
import { manuscrito } from '@poc/compartilhado/manuscritos.ts'
import {
  buscaCandidatos,
  candidato,
  meuConvite,
  painel,
  pedidoConviteRevisao,
  pedidoDecisao,
  pedidoParecer,
  pedidoPonto,
  pedidoResposta,
  pedidoTriagem,
  ponto,
  revisaoEditor,
  rodadaDecidida,
} from '@poc/compartilhado/revisao.ts'
import { sigla } from '@poc/compartilhado/revistas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirEditorDaRevista, exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { lerManuscrito } from '../manuscritos/leitura.ts'
import { buscarCandidatos, cancelarConvite, convidar, lerMeuConvite, listarMeusConvites, responder } from '../revisao/convites.ts'
import { decidir, lerPareceresLiberados, lerRevisaoEditor } from '../revisao/decisao.ts'
import { criarPonto, entregar, lerParecer, removerPonto, salvarParecer } from '../revisao/parecer.ts'
import { lerPainel, triar } from '../revisao/triagem.ts'

const params = z.object({ id })
const paramsConvite = z.object({ cid: id })
const tags = ['revisão']

function rotasEditor(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/revistas/:sigla/painel', {
      schema: { summary: 'Painel da revista: manuscritos por etapa (editores da revista)', tags, params: z.object({ sigla }), response: { 200: painel } },
    }, async (pedido, resposta) => {
      const { usuario, revistaId } = await exigirEditorDaRevista(ctx, pedido, resposta, pedido.params.sigla)
      return lerPainel(ctx.banco, usuario, revistaId)
    })

    app.post('/api/manuscritos/:id/triagem', {
      schema: { summary: 'Recebe o manuscrito na triagem ou recusa com motivo (editor)', tags, params, body: pedidoTriagem, response: { 200: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => triar(trx, usuario, pedido.params.id, pedido.body))
      return lerManuscrito(ctx.banco, usuario, pedido.params.id)
    })

    app.get('/api/manuscritos/:id/candidatos', {
      schema: { summary: 'Revisores da revista para convidar, com bloqueios e alertas (editor)', tags, params, querystring: buscaCandidatos, response: { 200: z.array(candidato) } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return buscarCandidatos(ctx.banco, usuario, pedido.params.id, pedido.query.busca)
    })

    app.get('/api/manuscritos/:id/revisao', {
      schema: { summary: 'Convites, conflitos e pareceres da rodada (editor)', tags, params, response: { 200: revisaoEditor } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerRevisaoEditor(ctx.banco, usuario, pedido.params.id)
    })

    app.post('/api/manuscritos/:id/convites', {
      schema: { summary: 'Convida um revisor da revista (editor)', tags, params, body: pedidoConviteRevisao, response: { 201: revisaoEditor } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => convidar(trx, usuario, pedido.params.id, pedido.body.revisorId))
      return resposta.status(201).send(await lerRevisaoEditor(ctx.banco, usuario, pedido.params.id))
    })

    app.delete('/api/revisoes/:cid', {
      schema: { summary: 'Cancela um convite em aberto (editor)', tags, params: paramsConvite, response: { 200: revisaoEditor } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const manuscritoId = await emTransacao(ctx.banco, usuario.id, (trx) => cancelarConvite(trx, usuario, pedido.params.cid))
      return lerRevisaoEditor(ctx.banco, usuario, manuscritoId)
    })

    app.post('/api/manuscritos/:id/decisao', {
      schema: { summary: 'Decide a rodada e libera os pareceres ao autor (editor)', tags, params, body: pedidoDecisao, response: { 200: manuscrito } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => decidir(trx, usuario, pedido.params.id, pedido.body))
      return lerManuscrito(ctx.banco, usuario, pedido.params.id)
    })
  }
}

function rotasRevisor(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/revisoes', {
      schema: { summary: 'Meus convites de revisão pendentes e aceitos', tags, response: { 200: z.array(meuConvite) } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return listarMeusConvites(ctx.banco, usuario)
    })

    app.get('/api/revisoes/:cid', {
      schema: { summary: 'Um convite de revisão: título, resumo e prazos (revisor convidado)', tags, params: paramsConvite, response: { 200: meuConvite } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerMeuConvite(ctx.banco, usuario, pedido.params.cid)
    })

    app.post('/api/revisoes/:cid/resposta', {
      schema: { summary: 'Aceita, com declaração de conflito, ou recusa o convite (revisor convidado)', tags, params: paramsConvite, body: pedidoResposta, response: { 200: meuConvite, 204: z.null() } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => responder(trx, usuario, pedido.params.cid, pedido.body))
      if (!pedido.body.aceitar) return resposta.status(204).send(null)
      return lerMeuConvite(ctx.banco, usuario, pedido.params.cid)
    })

    app.get('/api/manuscritos/:id/parecer', {
      schema: { summary: 'Meu parecer deste manuscrito, com a nota ao editor (revisor)', tags, params, response: { 200: meuParecer } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerParecer(ctx.banco, usuario, pedido.params.id)
    })

    app.put('/api/manuscritos/:id/parecer', {
      schema: { summary: 'Guarda o rascunho do parecer (revisor, antes da entrega)', tags, params, body: pedidoParecer, response: { 200: meuParecer } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => salvarParecer(trx, usuario, pedido.params.id, pedido.body))
      return lerParecer(ctx.banco, usuario, pedido.params.id)
    })

    app.post('/api/manuscritos/:id/pontos', {
      schema: { summary: 'Prende um ponto a um trecho da versão em revisão (revisor)', tags, params, body: pedidoPonto, response: { 201: ponto } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const novo = await emTransacao(ctx.banco, usuario.id, (trx) => criarPonto(trx, usuario, pedido.params.id, pedido.body))
      return resposta.status(201).send(novo)
    })

    app.delete('/api/manuscritos/:id/pontos/:numero', {
      schema: { summary: 'Tira um ponto do rascunho do parecer (revisor)', tags, params: params.extend({ numero: z.coerce.number().int().min(1).max(100000) }), response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => removerPonto(trx, usuario, pedido.params.id, pedido.params.numero))
      return resposta.status(204).send(null)
    })

    app.post('/api/manuscritos/:id/parecer/entregar', {
      schema: { summary: 'Entrega o parecer; depois disso ele não muda (revisor)', tags, params, response: { 200: meuParecer } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => entregar(trx, usuario, pedido.params.id))
      return lerParecer(ctx.banco, usuario, pedido.params.id)
    })

    app.get('/api/manuscritos/:id/pareceres', {
      schema: { summary: 'Decisões e pareceres liberados, sem nomes nem notas (autor e editor)', tags, params, response: { 200: z.array(rodadaDecidida) } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerPareceresLiberados(ctx.banco, usuario, pedido.params.id)
    })
  }
}

export function rotasRevisao(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    await app.register(rotasEditor(ctx))
    await app.register(rotasRevisor(ctx))
  }
}
