// Configuração da API, lida das variáveis de ambiente (TRD §7). Segredos vêm do OCI Vault em produção; aqui só os nomes.
import { z } from 'zod'
import { PASTA_EXPORTACOES_PADRAO } from './conta/exportacao.ts'

const esquemaConfig = z.object({
  PORTA: z.coerce.number().int().min(1).max(65535).default(3000),
  // Conexão como req_api (CLAUDE.md, seção Banco).
  DATABASE_URL: z.string().min(1),
  // Endereço do app, usado na checagem de Origin (AM-018). Sem domínio, é https:// e o IP da VM.
  ORIGEM_APP: z.url(),
  // Chave do better-auth: assina os cookies e cifra o segredo do segundo fator. Vem do OCI Vault em produção.
  SEGREDO_AUTH: z.string().min(32),
  NIVEL_LOG: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  // Arquivos de exportação dos próprios dados (RF-031, AM-023): pasta gravável fora de qualquer pasta servida.
  PASTA_EXPORTACOES: z.string().startsWith('/').default(PASTA_EXPORTACOES_PADRAO),
})

export type Config = z.infer<typeof esquemaConfig>

export function lerConfig(ambiente: NodeJS.ProcessEnv): Config {
  const resultado = esquemaConfig.safeParse(ambiente)
  if (!resultado.success) {
    const faltando = resultado.error.issues.map((i) => i.path.join('.')).join(', ')
    throw new Error(`Configuração inválida: ${faltando}`)
  }
  return resultado.data
}
