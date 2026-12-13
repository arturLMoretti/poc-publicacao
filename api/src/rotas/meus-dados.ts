// Meus dados (RF-029 a RF-032; FL-017, FL-018): ver, corrigir, exportar e excluir a conta. Cada rota só mexe nos dados
// de quem está logado; não há id de pessoa no caminho, então outro membro nunca alcança os dados de alguém.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import {
  exportacao,
  MENSAGEM_EXPORTACAO_PEDIDA,
  meusDados,
  pedidoBaixarExportacao,
  pedidoCorrecaoAutoria,
  pedidoExcluirConta,
  pedidoPerfil,
} from '@poc/compartilhado/meus-dados.ts'
import { NOME_COOKIE } from '../autenticacao/auth.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirUsuario } from '../autenticacao/sessao.ts'
import { emTransacao } from '../banco.ts'
import { corrigirPerfil, pedirCorrecaoAutoria } from '../conta/corrigir.ts'
import { excluirConta } from '../conta/excluir.ts'
import { apagarArquivos, gerarExportacoesPendentes, lerArquivoExportacao, lerExportacao, pedirExportacao } from '../conta/exportacao.ts'
import { lerMeusDados } from '../conta/meus-dados.ts'
import { exigirSenhaAtual } from '../conta/senha-atual.ts'
import { resumoDoErro } from '../erros.ts'

const semCorpo = { 204: z.null() }
const comMensagem = z.object({ mensagem: z.string() })
// Os cookies que o better-auth grava; ao excluir a conta, o navegador apaga todos (a sessão já saiu do banco).
const COOKIES_SESSAO = ['session_token', 'session_data', 'dont_remember', 'two_factor'].map((c) => `${NOME_COOKIE}.${c}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`)

export function rotasMeusDados(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/eu/dados', {
      schema: { summary: 'Meus dados: perfil, revistas que edito, autorias, revisões feitas e declarações de conflito', tags: ['meus dados'], response: { 200: meusDados } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerMeusDados(ctx.banco, usuario.id)
    })

    app.patch('/api/eu', {
      schema: { summary: 'Corrige o próprio perfil; a autoria dos manuscritos não publicados acompanha', tags: ['meus dados'], body: pedidoPerfil, response: semCorpo },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await emTransacao(ctx.banco, usuario.id, (trx) => corrigirPerfil(trx, usuario, pedido.body))
      return resposta.status(204).send(null)
    })

    app.post('/api/eu/correcao-autoria', {
      schema: { summary: 'Pede ao editor a correção da própria autoria numa publicação', tags: ['meus dados'], body: pedidoCorrecaoAutoria, response: { 200: comMensagem } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return emTransacao(ctx.banco, usuario.id, (trx) => pedirCorrecaoAutoria(trx, usuario, pedido.body))
    })

    app.get('/api/eu/exportacao', {
      schema: { summary: 'Situação da exportação dos meus dados', tags: ['meus dados'], response: { 200: exportacao } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return lerExportacao(ctx.banco, usuario.id)
    })

    app.post('/api/eu/exportacao', {
      schema: { summary: 'Pede a exportação dos meus dados; o arquivo fica pronto em até 24 horas', tags: ['meus dados'], response: { 200: comMensagem } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      const anteriores = await emTransacao(ctx.banco, usuario.id, (trx) => pedirExportacao(trx, usuario.id))
      await apagarArquivos(ctx.pastaExportacoes, anteriores)
      // Fora do pedido HTTP; se falhar, a pessoa recebe o aviso e a rotina diária não repete o que já falhou.
      void gerarExportacoesPendentes(ctx.banco, ctx.pastaExportacoes).catch((erro: unknown) => pedido.log.error(resumoDoErro(erro), 'exportação falhou'))
      return { mensagem: MENSAGEM_EXPORTACAO_PEDIDA }
    })

    app.post('/api/eu/exportacao/arquivo', {
      schema: { summary: 'Baixa o arquivo da exportação, pedindo a senha (AM-006, AM-023)', tags: ['meus dados'], body: pedidoBaixarExportacao, produces: ['application/json'] },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await exigirSenhaAtual(ctx, usuario.id, pedido.body.senha)
      const arquivo = await lerArquivoExportacao(ctx.banco, ctx.pastaExportacoes, usuario.id)
      return resposta
        .header('content-type', 'application/json; charset=utf-8')
        .header('content-disposition', 'attachment; filename="meus-dados.json"')
        .header('cache-control', 'no-store')
        .send(arquivo)
    })

    app.delete('/api/eu', {
      schema: { summary: 'Exclui a própria conta, pedindo a senha; publicações continuam no ar', tags: ['meus dados'], body: pedidoExcluirConta, response: semCorpo },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      await excluirConta(ctx, usuario, pedido.body.senha)
      return resposta.header('set-cookie', COOKIES_SESSAO).status(204).send(null)
    })
  }
}
