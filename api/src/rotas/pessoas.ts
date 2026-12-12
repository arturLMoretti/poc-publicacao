// Pessoas e troca de senha por link (FL-014, AM-003, AM-004). Sem e-mail, o admin gera o link e copia;
// gerar o link fica na auditoria (gatilho de trocas_senha) e avisa a pessoa no sino.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { sql } from 'kysely'
import { z } from 'zod'
import { id, linkGerado, pedidoNovaSenha, pessoa, tokenLink, trocaAberta } from '@poc/compartilhado/contas.ts'
import { emTransacao, type Banco, type Transacao } from '../banco.ts'
import { avisar, conferirSenhaNova, dataDoAviso, gravarHashSenha, linkDoApp, VALIDADE_TROCA_MS } from '../autenticacao/contas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { exigirAdmin } from '../autenticacao/sessao.ts'
import { hashToken, novoToken } from '../autenticacao/tokens.ts'
import { ErroApi } from '../erros.ts'

function trocaValida(banco: Banco | Transacao, token: string) {
  return banco
    .selectFrom('trocas_senha')
    .innerJoin('usuarios', 'usuarios.id', 'trocas_senha.usuario_id')
    .select(['trocas_senha.id', 'trocas_senha.usuario_id', 'trocas_senha.created_at', 'usuarios.email'])
    .where('trocas_senha.token_hash', '=', hashToken(token))
    .where('trocas_senha.usado_em', 'is', null)
    .where('trocas_senha.expira_em', '>', new Date())
    .where('usuarios.papel', 'in', ['membro', 'admin'])
}

export function rotasPessoas(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/pessoas', {
      schema: { summary: 'Membros e admins (só admin)', tags: ['pessoas'], response: { 200: z.array(pessoa) } },
    }, async (pedido, resposta) => {
      await exigirAdmin(ctx, pedido, resposta)
      const linhas = await ctx.banco
        .selectFrom('usuarios')
        .select(['id', 'nome', 'email', 'papel', 'segundo_fator_ativo', 'created_at'])
        .where('papel', 'in', ['membro', 'admin'])
        .orderBy('nome')
        .execute()
      return linhas.map((l) => ({
        id: l.id, nome: l.nome ?? '', email: l.email ?? '', papel: l.papel === 'admin' ? 'admin' as const : 'membro' as const,
        segundoFatorAtivo: l.segundo_fator_ativo, criadaEm: l.created_at.toISOString(),
      }))
    })

    app.post('/api/pessoas/:id/troca-senha', {
      schema: {
        summary: 'Gera o link de troca de senha de um membro, válido por 24 horas (só admin)',
        tags: ['pessoas'],
        params: z.object({ id }),
        response: { 201: linkGerado },
      },
    }, async (pedido, resposta) => {
      const admin = await exigirAdmin(ctx, pedido, resposta)
      const { token, expiraEm } = await emTransacao(ctx.banco, admin.id, (trx) => gravarTroca(trx, pedido.params.id, admin.id))
      return resposta.status(201).send({ link: linkDoApp(ctx, `/troca-senha/${token}`), expiraEm: expiraEm.toISOString() })
    })

    app.get('/api/troca-senha/:token', {
      schema: { summary: 'Confere um link de troca de senha', tags: ['conta'], params: z.object({ token: tokenLink }), response: { 200: trocaAberta } },
    }, async (pedido) => {
      const achada = await trocaValida(ctx.banco, pedido.params.token).executeTakeFirst()
      if (!achada?.email) throw new ErroApi('link_invalido')
      return { email: achada.email }
    })

    app.post('/api/troca-senha/:token', {
      schema: {
        summary: 'Grava a senha nova pelo link; todas as sessões da pessoa caem e o segundo fator continua ligado',
        tags: ['conta'],
        params: z.object({ token: tokenLink }),
        body: pedidoNovaSenha,
        response: { 204: z.null() },
      },
    }, async (pedido, resposta) => {
      await conferirSenhaNova(ctx, pedido.body.senha, 'senha')
      await emTransacao(ctx.banco, null, (trx) => usarTroca(trx, pedido.params.token, pedido.body.senha))
      return resposta.status(204).send(null)
    })
  }
}

async function gravarTroca(trx: Transacao, usuarioId: string, adminId: string, agora = new Date()) {
  const alvo = await trx.selectFrom('usuarios').select('id').where('id', '=', usuarioId).where('papel', 'in', ['membro', 'admin']).executeTakeFirst()
  if (!alvo) throw new ErroApi('sem_acesso')
  const { token, hash } = novoToken()
  const expiraEm = new Date(agora.getTime() + VALIDADE_TROCA_MS)
  // Só o link mais novo vale: os abertos vencem agora, e a linha fica para o histórico.
  await trx.updateTable('trocas_senha').set({ expira_em: agora }).where('usuario_id', '=', usuarioId).where('usado_em', 'is', null).where('expira_em', '>', agora).execute()
  await trx.insertInto('trocas_senha').values({ usuario_id: usuarioId, criado_por: adminId, token_hash: hash, expira_em: expiraEm, created_at: agora }).execute()
  await avisar(trx, usuarioId, 'link_troca_senha', `O admin gerou um link para trocar a sua senha em ${dataDoAviso(agora)}. Se você não pediu, fale com o admin.`)
  return { token, expiraEm }
}

async function usarTroca(trx: Transacao, token: string, senha: string, agora = new Date()) {
  const achada = await trocaValida(trx, token).forUpdate().executeTakeFirst()
  if (!achada) throw new ErroApi('link_invalido')
  await sql`SELECT set_config('req.ator', ${achada.usuario_id}, true)`.execute(trx)
  await gravarHashSenha(trx, achada.usuario_id, senha)
  await trx.updateTable('trocas_senha').set({ usado_em: agora }).where('id', '=', achada.id).execute()
  // Todas as sessões caem (AM-002). O segundo fator não é tocado (AM-004).
  await trx.deleteFrom('sessoes').where('usuario_id', '=', achada.usuario_id).execute()
  await avisar(trx, achada.usuario_id, 'senha_trocada', `Sua senha foi trocada por um link gerado pelo admin em ${dataDoAviso(achada.created_at)}.`)
}
