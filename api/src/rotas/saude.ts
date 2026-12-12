// Checagem de vida da API e do banco, usada pelo healthcheck do Docker Compose e pelo monitoramento (TRD §7, §8).
import { sql } from 'kysely'
import { z } from 'zod'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import type { Banco } from '../banco.ts'

export function rotasSaude(banco: Banco): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/api/saude', {
      schema: {
        summary: 'Confere se a API e o banco respondem',
        tags: ['infraestrutura'],
        response: { 200: z.object({ ok: z.literal(true) }) },
      },
    }, async () => {
      await sql`SELECT 1`.execute(banco)
      return { ok: true as const }
    })
  }
}
