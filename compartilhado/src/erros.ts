// Formato único das respostas de erro da API (CLAUDE.md: "devolve a lista do que corrigir quando recusa").
// O app e a API usam este mesmo esquema: a API para montar a resposta, o app para ler.
import { z } from 'zod'

export const codigosErro = [
  'entrada_invalida',
  'nao_autenticado',
  'credenciais_invalidas',
  'senha_incorreta',
  'codigo_invalido',
  'link_invalido',
  'segundo_fator_obrigatorio',
  'sem_acesso',
  'conflito',
  'origem_recusada',
  'tipo_nao_aceito',
  'muitas_tentativas',
  'grande_demais',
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
  // Igual para e-mail que não existe e senha errada (AM-001, AM-007).
  credenciais_invalidas: 'E-mail ou senha incorretos.',
  senha_incorreta: 'A senha atual não confere.',
  codigo_invalido: 'Código inválido. Confira e tente de novo.',
  // Igual para link que nunca existiu, já usado e vencido (AM-007).
  link_invalido: 'Este link é inválido ou venceu. Peça outro ao admin.',
  segundo_fator_obrigatorio: 'Ative o segundo fator para usar esta parte do app.',
  sem_acesso: 'Você não tem acesso a esta página.',
  // O motivo exato vem nos campos (por exemplo, a revista tem publicações).
  conflito: 'Não foi possível concluir. Veja o motivo.',
  origem_recusada: 'Pedido recusado.',
  tipo_nao_aceito: 'Pedido recusado.',
  muitas_tentativas: 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  // Corpo acima de 2 MB (AM-028). Não há texto nos fluxos para este caso.
  grande_demais: 'O conteúdo enviado é grande demais.',
  erro_interno: 'Algo deu errado. Tente de novo em instantes.',
}

// Esquema de entrada que recusa campo desconhecido em vez de descartá-lo (AM-012): quem manda `papel` no
// PATCH /api/eu recebe 400, não um 200 que ignora o campo. Vale só para o que chega; as respostas seguem z.object.
export function objetoEstrito<Forma extends z.core.$ZodLooseShape>(forma: Forma) {
  return z.strictObject(forma, {
    error: (problema) => (problema.code === 'unrecognized_keys' ? `Campo não aceito: ${problema.keys.join(', ')}.` : undefined),
  })
}
