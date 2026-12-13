// O que as rotas recebem: banco, better-auth, limite de tentativas, checagem de senha vazada e cache das páginas públicas.
import type { Banco } from '../banco.ts'
import type { CachePaginas } from '../publico/cache.ts'
import type { Auth } from './auth.ts'
import type { LimiteTentativas } from './limite.ts'
import type { VerificadorVazamento } from './senha.ts'

export interface ContextoApi {
  banco: Banco
  auth: Auth
  limite: LimiteTentativas
  senhaVazada: VerificadorVazamento
  origemApp: string
  // Páginas públicas montadas no servidor (ADR-002); publicar limpa o cache.
  paginas: CachePaginas
}
