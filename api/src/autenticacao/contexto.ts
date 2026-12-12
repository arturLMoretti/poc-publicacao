// O que as rotas de conta recebem: banco, better-auth, limite de tentativas e a checagem de senha vazada.
import type { Banco } from '../banco.ts'
import type { Auth } from './auth.ts'
import type { LimiteTentativas } from './limite.ts'
import type { VerificadorVazamento } from './senha.ts'

export interface ContextoApi {
  banco: Banco
  auth: Auth
  limite: LimiteTentativas
  senhaVazada: VerificadorVazamento
  origemApp: string
}
