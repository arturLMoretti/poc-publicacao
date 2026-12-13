// Código do app autenticador (RFC 6238: SHA-1, 30 s, 6 dígitos) para o editor entrar com segundo fator no teste.
import { createHmac } from 'node:crypto'

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function decodificarBase32(texto: string): Buffer {
  const bits = [...texto.toUpperCase().replace(/=+$/, '')].map((c) => ALFABETO.indexOf(c).toString(2).padStart(5, '0')).join('')
  const bytes: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(bytes)
}

export function codigoTotp(segredo: string): string {
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hmac = createHmac('sha1', decodificarBase32(segredo)).update(contador).digest()
  const inicio = (hmac.at(-1) ?? 0) & 0xf
  return String((hmac.readUInt32BE(inicio) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
