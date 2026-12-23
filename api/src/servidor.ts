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
import { criarAuth } from './autenticacao/auth.ts'
import type { ContextoApi } from './autenticacao/contexto.ts'
import { LimiteTentativas } from './autenticacao/limite.ts'
import { senhaVazadaNoHibp, type VerificadorVazamento } from './autenticacao/senha.ts'
import type { Banco } from './banco.ts'
import type { Config } from './config.ts'
import { PASTA_EXPORTACOES_PADRAO } from './conta/exportacao.ts'
import { enviarErro, tratarErro } from './erros.ts'
import { opcoesLog } from './log.ts'
import { CachePaginas } from './publico/cache.ts'
import { hashToken } from './autenticacao/tokens.ts'
import { exigirOrigem } from './origem.ts'
import { rotasAvisos } from './rotas/avisos.ts'
import { rotasMetricas } from './rotas/metricas.ts'
import { rotasConvites } from './rotas/convites.ts'
import { rotasEu } from './rotas/eu.ts'
import { rotasMeusDados } from './rotas/meus-dados.ts'
import { rotasPessoas } from './rotas/pessoas.ts'
import { rotasManuscritos } from './rotas/manuscritos.ts'
import { rotasCarta } from './rotas/carta.ts'
import { rotasPublicacoes } from './rotas/publicacoes.ts'
import { rotasRetiradas } from './rotas/retiradas.ts'
import { rotasPublicas } from './rotas/publicas.ts'
import { rotasRevisao } from './rotas/revisao.ts'
import { rotasRevistas } from './rotas/revistas.ts'
import { rotasSaude } from './rotas/saude.ts'
import { rotasSessao } from './rotas/sessao.ts'

export type OpcoesServidor = {
  config: Pick<Config, 'ORIGEM_APP' | 'NIVEL_LOG' | 'SEGREDO_AUTH'>
  banco: Banco
  // Nos testes, os logs vão para um destino que o teste lê (AM-022).
  destinoLog?: DestinationStream
  // Nos testes, a checagem de senha vazada não chama o Have I Been Pwned.
  senhaVazada?: VerificadorVazamento
  // Pasta dos arquivos de exportação (RF-031, AM-023), fora de qualquer pasta servida.
  pastaExportacoes?: string
  // Nos testes, um limite geral menor para chegar ao 429 sem mandar 100 pedidos.
  limiteGeral?: { max: number; timeWindow: number }
}

// AM-028: corpo de até 2 MB e no máximo 100 pedidos por minuto por endereço em toda a API. Login, senha atual e
// métricas públicas têm, além deste, o limite próprio de autenticacao/limite.ts.
export const LIMITE_CORPO = 2 * 1024 * 1024
export const LIMITE_GERAL = { max: 100, timeWindow: 60_000 }

// Só o salto imediato (o Caddy) é confiável para dizer o endereço de quem pediu; o resto do X-Forwarded-For é ignorado.
const confiarNoCaddy = (_endereco: string, salto: number) => salto === 0

export async function criarServidor({ config, banco, destinoLog, senhaVazada = senhaVazadaNoHibp, pastaExportacoes = PASTA_EXPORTACOES_PADRAO, limiteGeral = LIMITE_GERAL }: OpcoesServidor) {
  const logger = destinoLog ? { ...opcoesLog(config.NIVEL_LOG), stream: destinoLog } : opcoesLog(config.NIVEL_LOG)
  const app = Fastify({ logger, trustProxy: confiarNoCaddy, bodyLimit: LIMITE_CORPO }).withTypeProvider<ZodTypeProvider>()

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
  // Contagem só em memória e por hash do endereço: o IP não fica guardado nem no contador (como em limite.ts).
  await app.register(rateLimit, { ...limiteGeral, keyGenerator: (pedido) => hashToken(pedido.ip) })
  exigirOrigem(app, config.ORIGEM_APP)

  const ctx: ContextoApi = {
    banco,
    auth: criarAuth({ banco, origemApp: config.ORIGEM_APP, segredo: config.SEGREDO_AUTH }),
    limite: new LimiteTentativas(),
    senhaVazada,
    origemApp: config.ORIGEM_APP,
    paginas: new CachePaginas(),
    pastaExportacoes,
  }
  await app.register(rotasSaude(banco))
  await app.register(rotasSessao(ctx))
  await app.register(rotasEu(ctx))
  await app.register(rotasMeusDados(ctx))
  await app.register(rotasAvisos(ctx))
  await app.register(rotasMetricas(ctx))
  await app.register(rotasConvites(ctx))
  await app.register(rotasPessoas(ctx))
  await app.register(rotasRevistas(ctx))
  await app.register(rotasManuscritos(ctx))
  await app.register(rotasRevisao(ctx))
  await app.register(rotasCarta(ctx))
  await app.register(rotasPublicacoes(ctx))
  await app.register(rotasRetiradas(ctx))
  await app.register(rotasPublicas(ctx))
  return app
}
