// Entrar, confirmar o segundo fator e sair (TRD §4; AM-001, AM-002, AM-005, AM-007).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { pedidoCodigo, pedidoEntrar, respostaEntrar } from '@poc/compartilhado/contas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { cabecalhos, chamarAuth, repassarCookies } from '../autenticacao/sessao.ts'
import { ErroApi } from '../erros.ts'

const CODIGO_DO_APP = /^\d{6}$/

const muitasTentativas = () => new ErroApi('muitas_tentativas')

// Sair sem estar logado não é erro: a resposta é a mesma.
function semSessao(erro: unknown): { headers: Headers } {
  if (erro instanceof ErroApi) return { headers: new Headers() }
  throw erro
}

export function rotasSessao(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.post('/api/sessao', {
      schema: {
        summary: 'Entra com e-mail e senha. Quem tem segundo fator recebe segundoFator: true e confirma o código em seguida',
        tags: ['conta'],
        body: pedidoEntrar,
        response: { 200: respostaEntrar },
      },
    }, async (pedido, resposta) => {
      const chaveEmail = `email:${pedido.body.email.toLowerCase()}`
      const body = { email: pedido.body.email, password: pedido.body.senha }
      const { response, headers } = await ctx.limite.tentar(
        [chaveEmail, `endereco:${pedido.ip}`],
        () => chamarAuth(() => ctx.auth.api.signInEmail({ body, headers: cabecalhos(pedido), returnHeaders: true })),
        muitasTentativas,
      )
      ctx.limite.esquecer(chaveEmail)
      repassarCookies(resposta, headers)
      return { segundoFator: 'twoFactorRedirect' in response && response.twoFactorRedirect === true }
    })

    app.post('/api/sessao/segundo-fator', {
      schema: {
        summary: 'Confirma o login com o código do app autenticador ou com um código de recuperação',
        tags: ['conta'],
        body: pedidoCodigo,
        response: { 204: z.null() },
      },
    }, async (pedido, resposta) => {
      const body = { code: pedido.body.codigo }
      const headers = cabecalhos(pedido)
      const verificar = () => CODIGO_DO_APP.test(body.code)
        ? chamarAuth(() => ctx.auth.api.verifyTOTP({ body, headers, returnHeaders: true }))
        : chamarAuth(() => ctx.auth.api.verifyBackupCode({ body, headers, returnHeaders: true }))
      const resultado = await ctx.limite.tentar([`segundo-fator:${pedido.ip}`], verificar, muitasTentativas)
      repassarCookies(resposta, resultado.headers)
      return resposta.status(204).send(null)
    })

    app.delete('/api/sessao', {
      schema: { summary: 'Sai da conta neste navegador', tags: ['conta'], response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      const { headers } = await chamarAuth(() => ctx.auth.api.signOut({ headers: cabecalhos(pedido), returnHeaders: true })).catch(semSessao)
      repassarCookies(resposta, headers)
      return resposta.status(204).send(null)
    })
  }
}
