// Revistas, editores e membros convidados (RF-034, FL-014). Criar, mudar, encerrar, apagar e escolher editores
// é só do admin; ver é de todo membro; revisores e autores convidados são cuidados pelos editores da revista.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { id } from '@poc/compartilhado/contas.ts'
import { pedidoRoteiro, roteiro } from '@poc/compartilhado/revisao.ts'
import {
  membroRevista,
  papelNaRevista,
  pedidoCriarRevista,
  pedidoEditarRevista,
  pedidoEditores,
  pedidoMembroRevista,
  revista,
  sigla,
} from '@poc/compartilhado/revistas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirAdmin, exigirEditorDaRevista, exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { listarRevistas, revistaVisivel, travarRevista } from '../revistas/consultas.ts'
import { gravarEditores } from '../revistas/editores.ts'
import { apagarRevista, criarRevista, editarRevista, encerrarRevista } from '../revistas/gestao.ts'
import { adicionarMembro, listarMembros, removerMembro } from '../revistas/membros.ts'
import { gravarRoteiro, lerRoteiro } from '../revistas/roteiro.ts'

const params = z.object({ sigla })
const tags = ['revistas']

export function rotasRevistas(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/revistas', {
      schema: { summary: 'Revistas que a pessoa pode ver', tags, response: { 200: z.array(revista) } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return listarRevistas(ctx.banco, usuario)
    })

    app.get('/api/revistas/:sigla', {
      schema: { summary: 'Uma revista', tags, params, response: { 200: revista } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return revistaVisivel(ctx.banco, usuario, pedido.params.sigla)
    })

    app.post('/api/revistas', {
      schema: { summary: 'Cria uma revista com seus editores (só admin)', tags, body: pedidoCriarRevista, response: { 201: revista } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      await emTransacao(ctx.banco, admin.id, (trx) => criarRevista(trx, pedido.body, admin.id))
      return resposta.status(201).send(await revistaVisivel(ctx.banco, admin, pedido.body.sigla))
    })

    app.patch('/api/revistas/:sigla', {
      schema: { summary: 'Muda os dados da revista; a sigla não muda (só admin)', tags, params, body: pedidoEditarRevista, response: { 200: revista } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      await emTransacao(ctx.banco, admin.id, async (trx) => editarRevista(trx, await travarRevista(trx, pedido.params.sigla), pedido.body))
      // Nome e descrição aparecem na página pública da revista e nas dos registros.
      ctx.paginas.limpar()
      return revistaVisivel(ctx.banco, admin, pedido.params.sigla)
    })

    app.post('/api/revistas/:sigla/encerrar', {
      schema: { summary: 'Encerra a revista: param as submissões novas (só admin)', tags, params, response: { 200: revista } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      await emTransacao(ctx.banco, admin.id, async (trx) => encerrarRevista(trx, await travarRevista(trx, pedido.params.sigla)))
      ctx.paginas.limpar()
      return revistaVisivel(ctx.banco, admin, pedido.params.sigla)
    })

    app.delete('/api/revistas/:sigla', {
      schema: { summary: 'Apaga uma revista sem publicações nem manuscritos (só admin)', tags, params, response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      await emTransacao(ctx.banco, admin.id, async (trx) => apagarRevista(trx, await travarRevista(trx, pedido.params.sigla)))
      return resposta.status(204).send(null)
    })

    app.put('/api/revistas/:sigla/editores', {
      schema: { summary: 'Troca os editores; quem sai com manuscritos precisa de substituto (só admin)', tags, params, body: pedidoEditores, response: { 200: revista } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      await emTransacao(ctx.banco, admin.id, async (trx) => gravarEditores(trx, await travarRevista(trx, pedido.params.sigla), pedido.body, admin.id))
      return revistaVisivel(ctx.banco, admin, pedido.params.sigla)
    })

    rotasMembros(ctx, app)
    rotasRoteiro(ctx, app)
  }
}

type App = Parameters<FastifyPluginAsyncZod>[0]

function rotasMembros(ctx: ContextoApi, app: App) {
  app.get('/api/revistas/:sigla/membros', {
    schema: { summary: 'Revisores e autores convidados (editores da revista)', tags, params, response: { 200: z.array(membroRevista) } },
  }, async (pedido, resposta) => {
    const { revistaId } = await exigirEditorDaRevista(ctx, pedido, resposta, pedido.params.sigla)
    return listarMembros(ctx.banco, revistaId)
  })

  app.post('/api/revistas/:sigla/membros', {
    schema: { summary: 'Adiciona um revisor ou autor convidado (editores da revista)', tags, params, body: pedidoMembroRevista, response: { 201: z.array(membroRevista) } },
  }, async (pedido, resposta) => {
    const { usuario, revistaId } = await exigirEditorDaRevista(ctx, pedido, resposta, pedido.params.sigla)
    await emTransacao(ctx.banco, usuario.id, async (trx) => adicionarMembro(trx, await travarRevista(trx, pedido.params.sigla), pedido.body, usuario.id))
    return resposta.status(201).send(await listarMembros(ctx.banco, revistaId))
  })

  app.delete('/api/revistas/:sigla/membros/:papel/:usuarioId', {
    schema: {
      summary: 'Tira um revisor ou autor convidado; convites abertos do revisor são cancelados (editores da revista)',
      tags,
      params: params.extend({ papel: papelNaRevista, usuarioId: id }),
      response: { 204: z.null() },
    },
  }, async (pedido, resposta) => {
    const { usuario } = await exigirEditorDaRevista(ctx, pedido, resposta, pedido.params.sigla)
    const { papel, usuarioId } = pedido.params
    await emTransacao(ctx.banco, usuario.id, async (trx) => removerMembro(trx, await travarRevista(trx, pedido.params.sigla), papel, usuarioId))
    return resposta.status(204).send(null)
  })
}

// Roteiro de revisão por seção (RF-026; FL-014): só o admin lê e grava aqui; o revisor recebe junto do parecer.
function rotasRoteiro(ctx: ContextoApi, app: App) {
  app.get('/api/revistas/:sigla/roteiro', {
    schema: { summary: 'Roteiro de revisão por seção da revista (só admin)', tags, params, response: { 200: roteiro } },
  }, async (pedido, resposta) => {
    const admin = await exigirAdmin(ctx, pedido, resposta)
    return lerRoteiro(ctx.banco, (await revistaVisivel(ctx.banco, admin, pedido.params.sigla)).id)
  })

  app.put('/api/revistas/:sigla/roteiro', {
    schema: { summary: 'Troca o roteiro de revisão; seção vazia sai do roteiro (só admin)', tags, params, body: pedidoRoteiro, response: { 200: roteiro } },
  }, async (pedido, resposta) => {
    const admin = await exigirAdmin(ctx, pedido, resposta)
    const revistaId = await emTransacao(ctx.banco, admin.id, async (trx) => {
      const revista = await travarRevista(trx, pedido.params.sigla)
      await gravarRoteiro(trx, revista.id, pedido.body)
      return revista.id
    })
    return lerRoteiro(ctx.banco, revistaId)
  })
}
