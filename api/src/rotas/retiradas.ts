// Correção, retratação, versões anteriores e pedido de retirada (RF-023, RF-033; FL-005, FL-010).
// Corrigir, retratar e decidir a retirada: editor da revista que não é autor. Pedir e se manifestar: autores.
// Toda mudança limpa o cache das páginas públicas na hora (AM-024).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { id } from '@poc/compartilhado/contas.ts'
import { entradaCorrecao, entradaRetratacao } from '@poc/compartilhado/correcao.ts'
import { publicacao, sufixoRegistro } from '@poc/compartilhado/publicacoes.ts'
import { entradaDecisaoRetirada, entradaManifestacao, entradaRetirada, estadoRetirada } from '@poc/compartilhado/retirada.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { sufixoDaRetirada } from '../publicacao/acesso.ts'
import { corrigir, retratar } from '../publicacao/correcao.ts'
import { lerPublicacao } from '../publicacao/leitura.ts'
import { decidirRetirada, lerRetirada, manifestar, pedirRetirada } from '../publicacao/retirada.ts'

const tags = ['publicação']
const porSufixo = z.object({ sufixo: sufixoRegistro })

export function rotasRetiradas(ctx: ContextoApi): FastifyPluginAsyncZod {
  const ler = async (sufixo: string, numero?: number) => {
    const lida = await lerPublicacao(ctx.banco, sufixo, ctx.origemApp, numero)
    if (!lida) throw new ErroApi('sem_acesso')
    return lida
  }

  return async (app) => {
    app.post('/api/publicacoes/:sufixo/correcao', {
      schema: { summary: 'Publica uma correção como versão nova, com a nota do que mudou (editor)', tags, params: porSufixo, body: entradaCorrecao, response: { 201: publicacao } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => corrigir(trx, usuario, pedido.params.sufixo, pedido.body))
      ctx.paginas.limpar()
      return resposta.status(201).send(await ler(pedido.params.sufixo))
    })

    app.post('/api/publicacoes/:sufixo/retratacao', {
      schema: { summary: 'Retrata a publicação: a página fica no ar com o aviso e o motivo (editor)', tags, params: porSufixo, body: entradaRetratacao, response: { 200: publicacao } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => retratar(trx, usuario, pedido.params.sufixo, pedido.body.motivo))
      ctx.paginas.limpar()
      return ler(pedido.params.sufixo)
    })

    app.get('/api/publicacoes/:sufixo/versoes/:numero', {
      schema: { summary: 'Uma versão publicada anterior (aberta a todos)', tags, params: porSufixo.extend({ numero: z.coerce.number().int().min(1).max(999) }), response: { 200: publicacao } },
    }, async (pedido) => ler(pedido.params.sufixo, pedido.params.numero))

    app.get('/api/publicacoes/:sufixo/retirada', {
      schema: { summary: 'Pedido de retirada mais recente, como o autor ou o editor o veem', tags, params: porSufixo, response: { 200: estadoRetirada } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return emTransacao(ctx.banco, usuario.id, (trx) => lerRetirada(trx, usuario, pedido.params.sufixo))
    })

    app.post('/api/publicacoes/:sufixo/retirada', {
      schema: { summary: 'Pede a retirada da publicação, com motivo (autor)', tags, params: porSufixo, body: entradaRetirada, response: { 201: estadoRetirada } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const estado = await emTransacao(ctx.banco, usuario.id, async (trx) => {
        await pedirRetirada(trx, usuario, pedido.params.sufixo, pedido.body)
        return lerRetirada(trx, usuario, pedido.params.sufixo)
      })
      return resposta.status(201).send(estado)
    })

    app.post('/api/retiradas/:id/manifestacao', {
      schema: { summary: 'Manifestação de um coautor sobre o pedido de retirada (autor)', tags, params: z.object({ id }), body: entradaManifestacao, response: { 201: estadoRetirada } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const estado = await emTransacao(ctx.banco, usuario.id, async (trx) => {
        await manifestar(trx, usuario, pedido.params.id, pedido.body.texto)
        return lerRetirada(trx, usuario, await sufixoDaRetirada(trx, pedido.params.id))
      })
      return resposta.status(201).send(estado)
    })

    app.post('/api/retiradas/:id/decisao', {
      schema: { summary: 'Decide o pedido de retirada: aceitar tira o texto do ar (editor)', tags, params: z.object({ id }), body: entradaDecisaoRetirada, response: { 200: estadoRetirada } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const estado = await emTransacao(ctx.banco, usuario.id, async (trx) => {
        await decidirRetirada(trx, usuario, pedido.params.id, pedido.body)
        return lerRetirada(trx, usuario, await sufixoDaRetirada(trx, pedido.params.id))
      })
      ctx.paginas.limpar()
      return estado
    })
  }
}
