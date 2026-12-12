// Regras de senha (decisão 5 da segurança): argon2id, mínimo de 12 caracteres e recusa de senha vazada.
import { hash, verify } from '@node-rs/argon2'
import { isPasswordCompromised } from 'better-auth/plugins'

export { SENHA_MAXIMO, SENHA_MINIMO } from '@poc/compartilhado/contas.ts'

// Parâmetros mínimos recomendados pela OWASP para argon2id: 19 MiB, 2 passadas, 1 fio.
const PARAMETROS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }

export function gerarHashSenha(senha: string): Promise<string> {
  return hash(senha, PARAMETROS)
}

export function compararSenha(hashGuardado: string, senha: string): Promise<boolean> {
  return verify(hashGuardado, senha).catch(() => false)
}

// Manda ao Have I Been Pwned só os 5 primeiros caracteres do SHA-1 da senha (k-anonimato).
export type VerificadorVazamento = (senha: string) => Promise<boolean>
export const senhaVazadaNoHibp: VerificadorVazamento = isPasswordCompromised
