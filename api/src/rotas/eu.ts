// A própria conta: quem sou, trocar a senha e ligar o segundo fator (AM-002, AM-005, AM-006).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { eu, pedidoCodigo, pedidoSenhaAtual, pedidoTrocarSenha, segundoFatorNovo } from '@poc/compartilhado/contas.ts'
import { conferirSenhaNova } from '../autenticacao/contas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { cabecalhos, chamarAuth, exigirUsuario, precisaSegundoFator, repassarCookies } from '../autenticacao/sessao.ts'
import { ErroApi } from '../erros.ts'

const semCorpo = { 204: z.null() }

export function rotasEu(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/eu', {
      schema: { summary: 'Quem está logado e se precisa ligar o segundo fator', tags: ['conta'], response: { 200: eu } },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      return { ...usuario, precisaSegundoFator: await precisaSegundoFator(ctx, usuario) }
    })

    app.post('/api/eu/senha', {
      schema: {
        summary: 'Troca a própria senha, pedindo a atual; as outras sessões caem',
        tags: ['conta'],
        body: pedidoTrocarSenha,
        response: semCorpo,
      },
    }, async (pedido, resposta) => {
      await exigirUsuario(ctx, pedido, resposta)
      await conferirSenhaNova(ctx, pedido.body.senhaNova, 'senhaNova')
      const body = { currentPassword: pedido.body.senhaAtual, newPassword: pedido.body.senhaNova, revokeOtherSessions: true }
      const { headers } = await chamarAuth(() => ctx.auth.api.changePassword({ body, headers: cabecalhos(pedido), returnHeaders: true }))
      repassarCookies(resposta, headers)
      return resposta.status(204).send(null)
    })

    app.post('/api/eu/segundo-fator', {
      schema: {
        summary: 'Começa a ligar o segundo fator, pedindo a senha: devolve o endereço para o app autenticador e os códigos de recuperação',
        tags: ['conta'],
        body: pedidoSenhaAtual,
        response: { 200: segundoFatorNovo },
      },
    }, async (pedido, resposta) => {
      const usuario = await exigirUsuario(ctx, pedido, resposta)
      // Ligar de novo trocaria o segredo e deixaria o app autenticador antigo sem funcionar.
      if (usuario.segundoFatorAtivo) throw new ErroApi('entrada_invalida')
      const { response, headers } = await chamarAuth(() =>
        ctx.auth.api.enableTwoFactor({ body: { password: pedido.body.senha }, headers: cabecalhos(pedido), returnHeaders: true }),
      )
      repassarCookies(resposta, headers)
      // A POC só liga o app autenticador: o código por e-mail (method: 'otp') não está configurado em auth.ts.
      const totp = response as Extract<typeof response, { method: 'totp' }>
      return { uri: totp.totpURI, codigosRecuperacao: totp.backupCodes }
    })

    app.post('/api/eu/segundo-fator/confirmar', {
      schema: {
        summary: 'Termina de ligar o segundo fator com o primeiro código do app autenticador',
        tags: ['conta'],
        body: pedidoCodigo,
        response: semCorpo,
      },
    }, async (pedido, resposta) => {
      await exigirUsuario(ctx, pedido, resposta)
      const { headers } = await chamarAuth(() =>
        ctx.auth.api.verifyTOTP({ body: { code: pedido.body.codigo }, headers: cabecalhos(pedido), returnHeaders: true }),
      )
      repassarCookies(resposta, headers)
      return resposta.status(204).send(null)
    })
  }
}
