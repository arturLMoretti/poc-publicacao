// Proteção contra CSRF (AM-018): toda rota que grava confere o cabeçalho Origin contra o endereço do app.
// O corpo só é aceito como application/json: o parser de text/plain é removido no servidor.
import type { FastifyInstance } from 'fastify'
import { enviarErro } from './erros.ts'

const metodosQueGravam = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function exigirOrigem(app: FastifyInstance, origemApp: string) {
  const permitida = new URL(origemApp).origin
  app.addHook('onRequest', async (pedido, resposta) => {
    if (!metodosQueGravam.has(pedido.method)) return
    if (pedido.headers.origin !== permitida) return enviarErro(resposta, 'origem_recusada')
  })
}
