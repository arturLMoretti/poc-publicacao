// Sessão nas rotas da API: lê o cookie com o better-auth, renova o cookie quando a biblioteca renova a sessão
// e confere papel e segundo fator no banco, porque podem ter mudado depois do login (AM-005).
import { isAPIError } from 'better-auth/api'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { CodigoErro } from '@poc/compartilhado/erros.ts'
import { ErroApi } from '../erros.ts'
import type { ContextoApi } from './contexto.ts'

export interface Usuario {
  id: string
  nome: string
  email: string
  papel: 'membro' | 'admin'
  segundoFatorAtivo: boolean
}

export function cabecalhos(pedido: FastifyRequest): Headers {
  const resultado = new Headers()
  for (const [nome, valor] of Object.entries(pedido.headers)) {
    if (typeof valor === 'string') resultado.set(nome, valor)
    else if (Array.isArray(valor)) for (const v of valor) resultado.append(nome, v)
  }
  return resultado
}

export function repassarCookies(resposta: FastifyReply, origem: Headers) {
  const cookies = origem.getSetCookie()
  if (cookies.length > 0) resposta.header('set-cookie', cookies)
}

// Erros do better-auth que viram código nosso. O resto segue para o tratamento único como erro inesperado.
const codigosAuth = new Map<string, CodigoErro>(Object.entries({
  INVALID_EMAIL_OR_PASSWORD: 'credenciais_invalidas',
  INVALID_PASSWORD: 'senha_incorreta',
  INVALID_CODE: 'codigo_invalido',
  INVALID_BACKUP_CODE: 'codigo_invalido',
  OTP_HAS_EXPIRED: 'codigo_invalido',
  INVALID_TWO_FACTOR_COOKIE: 'nao_autenticado',
  TOTP_ALREADY_ENABLED: 'entrada_invalida',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'muitas_tentativas',
  ACCOUNT_TEMPORARILY_LOCKED: 'muitas_tentativas',
} satisfies Record<string, CodigoErro>))

export async function chamarAuth<T>(chamada: () => Promise<T>): Promise<T> {
  try {
    return await chamada()
  } catch (erro) {
    if (!isAPIError(erro)) throw erro
    const codigoAuth = typeof erro.body?.code === 'string' ? erro.body.code : ''
    const codigo = codigosAuth.get(codigoAuth)
    if (codigo) throw new ErroApi(codigo)
    if (erro.statusCode === 401) throw new ErroApi('nao_autenticado')
    throw erro
  }
}

export async function lerUsuario(ctx: ContextoApi, pedido: FastifyRequest, resposta: FastifyReply): Promise<Usuario | null> {
  const { response: sessao, headers } = await ctx.auth.api.getSession({ headers: cabecalhos(pedido), returnHeaders: true })
  repassarCookies(resposta, headers)
  if (!sessao) return null
  const linha = await ctx.banco
    .selectFrom('usuarios')
    .select(['id', 'nome', 'email', 'papel', 'segundo_fator_ativo'])
    .where('id', '=', sessao.user.id)
    .where('papel', 'in', ['membro', 'admin'])
    .executeTakeFirst()
  if (!linha?.nome || !linha.email) return null
  const papel = linha.papel === 'admin' ? 'admin' : 'membro'
  return { id: linha.id, nome: linha.nome, email: linha.email, papel, segundoFatorAtivo: linha.segundo_fator_ativo }
}

export async function exigirUsuario(ctx: ContextoApi, pedido: FastifyRequest, resposta: FastifyReply): Promise<Usuario> {
  const usuario = await lerUsuario(ctx, pedido, resposta)
  if (!usuario) throw new ErroApi('nao_autenticado')
  return usuario
}

// Admin e editores de alguma revista precisam do segundo fator (decisão 2 da segurança).
export async function precisaSegundoFator(ctx: ContextoApi, usuario: Usuario): Promise<boolean> {
  if (usuario.papel === 'admin') return true
  const editor = await ctx.banco.selectFrom('editores_revista').select('usuario_id').where('usuario_id', '=', usuario.id).executeTakeFirst()
  return editor !== undefined
}

export async function exigirAdmin(ctx: ContextoApi, pedido: FastifyRequest, resposta: FastifyReply): Promise<Usuario> {
  const usuario = await exigirUsuario(ctx, pedido, resposta)
  if (usuario.papel !== 'admin') throw new ErroApi('sem_acesso')
  if (!usuario.segundoFatorAtivo) throw new ErroApi('segundo_fator_obrigatorio')
  return usuario
}

// Editor desta revista, com segundo fator. O admin que não é editor dela não chega aqui (matriz do TRD).
export async function exigirEditorDaRevista(ctx: ContextoApi, pedido: FastifyRequest, resposta: FastifyReply, sigla: string) {
  const usuario = await exigirUsuario(ctx, pedido, resposta)
  const linha = await ctx.banco
    .selectFrom('editores_revista as e')
    .innerJoin('revistas as r', 'r.id', 'e.revista_id')
    .select('r.id')
    .where('r.sigla', '=', sigla)
    .where('e.usuario_id', '=', usuario.id)
    .executeTakeFirst()
  if (!linha) throw new ErroApi('sem_acesso')
  if (!usuario.segundoFatorAtivo) throw new ErroApi('segundo_fator_obrigatorio')
  return { usuario, revistaId: linha.id }
}
