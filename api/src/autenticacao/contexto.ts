// O que as rotas recebem: banco, better-auth, limite de tentativas, checagem de senha vazada, cache das páginas públicas
// e a pasta das exportações.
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
  // Onde ficam os arquivos de exportação dos próprios dados (RF-031, AM-023).
  pastaExportacoes: string
}
