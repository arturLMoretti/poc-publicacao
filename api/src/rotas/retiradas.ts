// Correção, retratação e versões anteriores (RF-023; FL-010). Corrigir e retratar: editor da revista que não é autor.
// Toda mudança limpa o cache das páginas públicas na hora (AM-024).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { entradaCorrecao, entradaRetratacao } from '@poc/compartilhado/correcao.ts'
import { publicacao, sufixoRegistro } from '@poc/compartilhado/publicacoes.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { corrigir, retratar } from '../publicacao/correcao.ts'
import { lerPublicacao } from '../publicacao/leitura.ts'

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
  }
}
