// Tratamento único de erros: toda recusa sai no formato de compartilhado/src/erros.ts.
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod'
import { mensagensErro, type CodigoErro, type RespostaErro } from '@poc/compartilhado/erros.ts'

const statusPorCodigo: Record<CodigoErro, number> = {
  entrada_invalida: 400,
  nao_autenticado: 401,
  credenciais_invalidas: 401,
  senha_incorreta: 400,
  codigo_invalido: 400,
  link_invalido: 404,
  segundo_fator_obrigatorio: 403,
  sem_acesso: 404, // sem permissão e inexistente respondem igual (fluxos, convenções)
  conflito: 409,
  origem_recusada: 403,
  tipo_nao_aceito: 415,
  muitas_tentativas: 429,
  grande_demais: 413,
  erro_interno: 500,
}

export class ErroApi extends Error {
  readonly codigo: CodigoErro
  readonly campos: RespostaErro['campos']

  constructor(codigo: CodigoErro, campos?: RespostaErro['campos']) {
    super(codigo)
    this.codigo = codigo
    this.campos = campos
  }
}

export function enviarErro(resposta: FastifyReply, codigo: CodigoErro, campos?: RespostaErro['campos']) {
  // eslint-disable-next-line security/detect-object-injection -- codigo só pode ser um valor da lista fechada CodigoErro
  const corpo: RespostaErro = { codigo, mensagem: mensagensErro[codigo], ...(campos ? { campos } : {}) }
  // eslint-disable-next-line security/detect-object-injection -- mesmo motivo da linha acima
  return resposta.status(statusPorCodigo[codigo]).send(corpo)
}

// Erros do próprio Fastify que viram um código conhecido.
const codigosFastify: Record<string, CodigoErro> = {
  FST_ERR_CTP_INVALID_MEDIA_TYPE: 'tipo_nao_aceito',
  FST_ERR_CTP_EMPTY_JSON_BODY: 'entrada_invalida',
  FST_ERR_CTP_INVALID_JSON_BODY: 'entrada_invalida',
  FST_ERR_RATE_LIMIT_EXCEEDED: 'muitas_tentativas',
  FST_ERR_CTP_BODY_TOO_LARGE: 'grande_demais',
}

export function tratarErro(erro: FastifyError, pedido: FastifyRequest, resposta: FastifyReply) {
  if (hasZodFastifySchemaValidationErrors(erro)) {
    const campos = erro.validation.map((v) => ({
      campo: v.instancePath.replace(/^\//, '').replaceAll('/', '.') || 'corpo',
      mensagem: v.message ?? 'Valor inválido.',
    }))
    return enviarErro(resposta, 'entrada_invalida', campos)
  }
  if (erro instanceof ErroApi) return enviarErro(resposta, erro.codigo, erro.campos)
  const conhecido = (erro.code && codigosFastify[erro.code]) || (erro.statusCode === 429 ? 'muitas_tentativas' : undefined)
  if (conhecido) return enviarErro(resposta, conhecido)
  // Erro inesperado: o log leva só o código e a rota, nunca a mensagem, que pode trazer dado do banco.
  pedido.log.error(resumoDoErro(erro), 'erro inesperado')
  return enviarErro(resposta, 'erro_interno')
}

// O que um erro leva ao log: só o código e o nome. A mensagem, a pilha e o detalhe do PostgreSQL ficam de fora,
// porque podem trazer e-mail, nome ou texto gravado no banco (AM-022). Vale para todo log de erro da API.
export function resumoDoErro(erro: unknown) {
  const codigo = typeof erro === 'object' && erro !== null && 'code' in erro && typeof erro.code === 'string' ? erro.code : 'sem_codigo'
  return { codigoErro: codigo, nomeErro: erro instanceof Error ? erro.name : typeof erro }
}
