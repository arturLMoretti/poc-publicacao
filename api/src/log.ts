// Logs em JSON com pino (TRD §8, AM-022): só método, rota, status e códigos.
// Nunca e-mail, nome, cookie, token, senha, texto de manuscrito, parecer ou nota.
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { LoggerOptions } from 'pino'

// Campos que, se algum dia entrarem num objeto de log, saem como [oculto].
export const camposOcultos = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  '*.email',
  '*.senha',
  '*.token',
  '*.nome',
  '*.texto',
  '*.secoes',
  '*.parecer',
  '*.nota',
]

export function opcoesLog(nivel: string): LoggerOptions {
  return {
    level: nivel,
    redact: { paths: camposOcultos, censor: '[oculto]' },
    serializers: {
      // A rota sai pelo modelo (/api/manuscritos/:id), nunca pelo endereço pedido, que pode trazer token na query.
      req: (req: FastifyRequest) => ({ metodo: req.method, rota: req.routeOptions?.url ?? 'desconhecida' }),
      res: (res: FastifyReply) => ({ status: res.statusCode }),
    },
  }
}
