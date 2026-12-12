// Links de convite e de troca de senha (AM-003): token aleatório de 32 bytes; no banco só fica o SHA-256.
import { createHash, randomBytes } from 'node:crypto'

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function novoToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashToken(token) }
}
