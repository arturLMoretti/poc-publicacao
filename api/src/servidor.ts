// Monta o servidor Fastify com os plugins e as proteções comuns a todas as rotas (TRD §2, §3).
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import swagger from '@fastify/swagger'
import Fastify from 'fastify'
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import type { DestinationStream } from 'pino'
import type { Banco } from './banco.ts'
import type { Config } from './config.ts'
import { enviarErro, tratarErro } from './erros.ts'
import { opcoesLog } from './log.ts'
import { exigirOrigem } from './origem.ts'
import { rotasSaude } from './rotas/saude.ts'

export type OpcoesServidor = {
  config: Pick<Config, 'ORIGEM_APP' | 'NIVEL_LOG'>
  banco: Banco
  // Nos testes, os logs vão para um destino que o teste lê (AM-022).
  destinoLog?: DestinationStream
}

// Só o salto imediato (o Caddy) é confiável para dizer o endereço de quem pediu; o resto do X-Forwarded-For é ignorado.
const confiarNoCaddy = (_endereco: string, salto: number) => salto === 0

export async function criarServidor({ config, banco, destinoLog }: OpcoesServidor) {
  const logger = destinoLog ? { ...opcoesLog(config.NIVEL_LOG), stream: destinoLog } : opcoesLog(config.NIVEL_LOG)
  const app = Fastify({ logger, trustProxy: confiarNoCaddy }).withTypeProvider<ZodTypeProvider>()

  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  app.setErrorHandler(tratarErro)
  app.setNotFoundHandler((_pedido, resposta) => enviarErro(resposta, 'sem_acesso'))
  app.removeContentTypeParser('text/plain') // só JSON (AM-018)

  await app.register(swagger, {
    openapi: {
      info: { title: 'API da POC de publicação e divulgação científica', version: '0.1.0' },
    },
    transform: jsonSchemaTransform,
  })
  await app.register(cookie)
  // O limite fica desligado por padrão e é ligado rota a rota (login, no lote 0b). Contagem só em memória, sem gravar IP.
  await app.register(rateLimit, { global: false })
  exigirOrigem(app, config.ORIGEM_APP)

  await app.register(rotasSaude(banco))
  return app
}
