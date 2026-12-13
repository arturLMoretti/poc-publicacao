// Regras comuns às rotas de conta: senha nova, links de uso único e avisos no sino.
import { ErroApi } from '../erros.ts'
import type { Transacao } from '../banco.ts'
import type { ContextoApi } from './contexto.ts'
import { gerarHashSenha } from './senha.ts'
import { novoToken } from './tokens.ts'

export const VALIDADE_CONVITE_MS = 7 * 24 * 60 * 60 * 1000
export const VALIDADE_TROCA_MS = 24 * 60 * 60 * 1000

// Recusa senha que já apareceu em vazamento (decisão 5). Se o Have I Been Pwned não responder, o pedido falha
// como erro inesperado em vez de aceitar uma senha que não foi conferida.
export async function conferirSenhaNova(ctx: ContextoApi, senha: string, campo: string) {
  if (await ctx.senhaVazada(senha)) {
    throw new ErroApi('entrada_invalida', [{ campo, mensagem: 'Esta senha já apareceu em vazamentos. Escolha outra.' }])
  }
}

export function linkDoApp(ctx: ContextoApi, caminho: string): string {
  return new URL(caminho, ctx.origemApp).toString()
}

const formatoData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

export function dataDoAviso(data: Date): string {
  return formatoData.format(data).replace(', ', ' às ')
}

export async function avisar(trx: Transacao, usuarioId: string, tipo: string, texto: string) {
  await trx.insertInto('avisos').values({ usuario_id: usuarioId, tipo, texto }).execute()
}

// O link do aviso é um caminho do próprio app (o banco confere que começa com /).
export async function avisarComLink(trx: Transacao, usuarioId: string, aviso: { tipo: string; texto: string; link: string; manuscrito_id?: string; publicacao_id?: string }) {
  await trx.insertInto('avisos').values({ usuario_id: usuarioId, ...aviso }).execute()
}

export interface NovoConvite {
  email: string
  papel: 'membro' | 'admin'
  criadoPor: string | null
}

// Um convite novo para o mesmo e-mail substitui os que ainda estavam abertos: só o link mais novo funciona.
export async function gravarConvite(trx: Transacao, convite: NovoConvite, agora = new Date()) {
  const { token, hash } = novoToken()
  const expiraEm = new Date(agora.getTime() + VALIDADE_CONVITE_MS)
  await trx.deleteFrom('convites_entrada').where('email', '=', convite.email).where('usado_em', 'is', null).execute()
  await trx
    .insertInto('convites_entrada')
    .values({ email: convite.email, papel: convite.papel, criado_por: convite.criadoPor, token_hash: hash, expira_em: expiraEm, created_at: agora })
    .execute()
  return { token, expiraEm }
}

export async function gravarHashSenha(trx: Transacao, usuarioId: string, senha: string) {
  await trx.updateTable('contas').set({ senha_hash: await gerarHashSenha(senha) }).where('usuario_id', '=', usuarioId).where('provedor', '=', 'credential').execute()
}
