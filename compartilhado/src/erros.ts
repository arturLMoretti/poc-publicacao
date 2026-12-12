// Formato único das respostas de erro da API (CLAUDE.md: "devolve a lista do que corrigir quando recusa").
// O app e a API usam este mesmo esquema: a API para montar a resposta, o app para ler.
import { z } from 'zod'

export const codigosErro = [
  'entrada_invalida',
  'nao_autenticado',
  'sem_acesso',
  'origem_recusada',
  'tipo_nao_aceito',
  'muitas_tentativas',
  'erro_interno',
] as const

export type CodigoErro = (typeof codigosErro)[number]

export const campoInvalido = z.object({
  campo: z.string(),
  mensagem: z.string(),
})

export const respostaErro = z.object({
  codigo: z.enum(codigosErro),
  mensagem: z.string(),
  campos: z.array(campoInvalido).optional(),
})

export type RespostaErro = z.infer<typeof respostaErro>

// Textos das convenções dos fluxos (docs/02-fluxos.md, "Estados comuns a todas as telas").
// "Sem permissão" e "inexistente" usam a mesma mensagem, para não revelar que algo existe.
export const mensagensErro: Record<CodigoErro, string> = {
  entrada_invalida: 'Confira os campos indicados.',
  nao_autenticado: 'Entre para continuar.',
  sem_acesso: 'Você não tem acesso a esta página.',
  origem_recusada: 'Pedido recusado.',
  tipo_nao_aceito: 'Pedido recusado.',
  muitas_tentativas: 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  erro_interno: 'Algo deu errado. Tente de novo em instantes.',
}
