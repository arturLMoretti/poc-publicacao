// Convites de entrada (FL-014, AM-003, AM-007): o admin gera um link de uso único válido por 7 dias.
// Só o hash do token fica no banco; o link aparece uma vez, para o admin copiar.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { sql } from 'kysely'
import { z } from 'zod'
import { conviteAberto, convite, id, linkGerado, pedidoAceitarConvite, pedidoConvite, respostaEntrar, tokenLink } from '@poc/compartilhado/contas.ts'
import { emTransacao, type Banco, type Transacao } from '../banco.ts'
import { conferirSenhaNova, gravarConvite, linkDoApp } from '../autenticacao/contas.ts'
import { gerarHashSenha } from '../autenticacao/senha.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { cabecalhos, exigirAdmin, repassarCookies } from '../autenticacao/sessao.ts'
import { hashToken } from '../autenticacao/tokens.ts'
import { ErroApi } from '../erros.ts'

const porToken = z.object({ token: tokenLink })

function conviteValido(banco: Banco | Transacao, token: string) {
  return banco
    .selectFrom('convites_entrada')
    .select(['id', 'email', 'papel'])
    .where('token_hash', '=', hashToken(token))
    .where('usado_em', 'is', null)
    .where('expira_em', '>', new Date())
}

async function jaEhMembro(banco: Banco | Transacao, email: string) {
  return (await banco.selectFrom('usuarios').select('id').where('email', '=', email).executeTakeFirst()) !== undefined
}

export function rotasConvites(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.post('/api/convites', {
      schema: { summary: 'Gera o link de convite (só admin)', tags: ['pessoas'], body: pedidoConvite, response: { 201: linkGerado } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      if (await jaEhMembro(ctx.banco, pedido.body.email)) {
        throw new ErroApi('entrada_invalida', [{ campo: 'email', mensagem: 'Esta pessoa já é membro.' }])
      }
      const { token, expiraEm } = await emTransacao(ctx.banco, admin.id, (trx) => gravarConvite(trx, { ...pedido.body, criadoPor: admin.id }))
      return resposta.status(201).send({ link: linkDoApp(ctx, `/convite/${token}`), expiraEm: expiraEm.toISOString() })
    })

    app.get('/api/convites', {
      schema: { summary: 'Convites ainda abertos (só admin)', tags: ['pessoas'], response: { 200: z.array(convite) } },
    }, async (pedido, resposta) => {
      await exigirAdmin(ctx, pedido, resposta)
      const linhas = await ctx.banco
        .selectFrom('convites_entrada')
        .select(['id', 'email', 'papel', 'expira_em', 'created_at'])
        .where('usado_em', 'is', null)
        .where('expira_em', '>', new Date())
        .orderBy('created_at', 'desc')
        .execute()
      return linhas.map((l) => ({
        id: l.id, email: l.email, papel: l.papel === 'admin' ? 'admin' as const : 'membro' as const,
        expiraEm: l.expira_em.toISOString(), criadoEm: l.created_at.toISOString(),
      }))
    })

    app.delete('/api/convites/:id', {
      schema: { summary: 'Cancela um convite aberto (só admin)', tags: ['pessoas'], params: z.object({ id }), response: { 204: z.null() } },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      const apagado = await emTransacao(ctx.banco, admin.id, (trx) =>
        trx.deleteFrom('convites_entrada').where('id', '=', pedido.params.id).where('usado_em', 'is', null).executeTakeFirst(),
      )
      if (apagado.numDeletedRows === 0n) throw new ErroApi('sem_acesso')
      return resposta.status(204).send(null)
    })

    app.get('/api/convites/aberto/:token', {
      schema: { summary: 'Confere um link de convite', tags: ['pessoas'], params: porToken, response: { 200: conviteAberto } },
    }, async (pedido) => {
      const achado = await conviteValido(ctx.banco, pedido.params.token).executeTakeFirst()
      if (!achado) throw new ErroApi('link_invalido')
      return { email: achado.email }
    })

    app.post('/api/convites/aberto/:token', {
      schema: {
        summary: 'Aceita o convite: cria a conta com nome e senha e já entra',
        tags: ['pessoas'],
        params: porToken,
        body: pedidoAceitarConvite,
        response: { 201: respostaEntrar },
      },
    }, async (pedido, resposta) => {
      await conferirSenhaNova(ctx, pedido.body.senha, 'senha')
      const email = await emTransacao(ctx.banco, null, (trx) => aceitarConvite(trx, pedido.params.token, pedido.body))
      const { headers } = await ctx.auth.api.signInEmail({ body: { email, password: pedido.body.senha }, headers: cabecalhos(pedido), returnHeaders: true })
      repassarCookies(resposta, headers)
      return resposta.status(201).send({ segundoFator: false })
    })
  }
}

async function aceitarConvite(trx: Transacao, token: string, dados: { nome: string; senha: string }) {
  // FOR UPDATE: dois pedidos com o mesmo link ao mesmo tempo não criam duas contas.
  const achado = await conviteValido(trx, token).forUpdate().executeTakeFirst()
  if (!achado || (await jaEhMembro(trx, achado.email))) throw new ErroApi('link_invalido')
  const usuario = await trx
    .insertInto('usuarios')
    .values({ nome: dados.nome, email: achado.email, papel: achado.papel, email_verificado: true })
    .returning('id')
    .executeTakeFirstOrThrow()
  // Daqui em diante a auditoria registra a própria pessoa como quem age.
  await sql`SELECT set_config('req.ator', ${usuario.id}, true)`.execute(trx)
  const senhaHash = await gerarHashSenha(dados.senha)
  await trx.insertInto('contas').values({ usuario_id: usuario.id, conta_id: usuario.id, provedor: 'credential', senha_hash: senhaHash }).execute()
  await trx.updateTable('convites_entrada').set({ usado_em: new Date(), usuario_id: usuario.id }).where('id', '=', achado.id).execute()
  return achado.email
}
