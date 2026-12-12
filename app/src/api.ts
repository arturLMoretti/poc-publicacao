// Pedidos à API do próprio app. O cookie de sessão vai sozinho (mesma origem) e o navegador manda o Origin
// nos pedidos que gravam, que a API confere (AM-018). Toda resposta é conferida pelo esquema compartilhado.
import type { z } from 'zod'
import { mensagensErro, respostaErro, type RespostaErro } from '@poc/compartilhado/erros.ts'

export class ErroDaApi extends Error {
  readonly status: number
  readonly corpo: RespostaErro

  constructor(status: number, corpo: RespostaErro) {
    super(corpo.mensagem)
    this.status = status
    this.corpo = corpo
  }
}

const erroGenerico: RespostaErro = { codigo: 'erro_interno', mensagem: mensagensErro.erro_interno }

type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export async function pedir<T extends z.ZodType>(esquema: T, metodo: Metodo, caminho: string, corpo?: object): Promise<z.infer<T>> {
  const resposta = await fetch(caminho, {
    method: metodo,
    credentials: 'same-origin',
    headers: corpo ? { 'content-type': 'application/json' } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const json: unknown = resposta.status === 204 ? null : await resposta.json().catch(() => null)
  if (!resposta.ok) {
    const lido = respostaErro.safeParse(json)
    throw new ErroDaApi(resposta.status, lido.success ? lido.data : erroGenerico)
  }
  return esquema.parse(json)
}

// Mensagem para mostrar num formulário: a do erro da API, com o que corrigir em cada campo.
export function mensagemDeErro(erro: unknown): string[] {
  if (!(erro instanceof ErroDaApi)) return [mensagensErro.erro_interno]
  const campos = erro.corpo.campos?.map((c) => c.mensagem) ?? []
  return campos.length > 0 ? campos : [erro.corpo.mensagem]
}
