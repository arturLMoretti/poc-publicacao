// Pedido de retirada de uma publicação (RF-033; FL-005, FL-010), usado pela API e pelo app.
// Quatro passos fixos: o autor pede com motivo; os coautores membros têm 15 dias para se manifestar; o editor decide
// em até 30 dias do pedido; se aceito, o texto sai do ar e a página fica com os metadados e o aviso.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { id } from './contas.ts'
import { textoObrigatorio } from './correcao.ts'
import { dataCurta, situacaoPublicacao } from './publicacoes.ts'

export const DIAS_MANIFESTACAO = 15
export const DIAS_DECISAO = 30
const data = z.iso.datetime()

export const entradaRetirada = objetoEstrito({
  motivo: textoObrigatorio('Escreva o motivo do pedido.', 'no motivo'),
  // Coautores sem conta não recebem aviso (decisão 2 dos fluxos): quem pede confirma que os avisou.
  avisouCoautoresSemConta: z.boolean(),
})
export const entradaManifestacao = objetoEstrito({ texto: textoObrigatorio('Escreva a sua manifestação.', 'na manifestação') })
export const entradaDecisaoRetirada = z.discriminatedUnion('decisao', [
  objetoEstrito({ decisao: z.literal('aceitar') }),
  objetoEstrito({ decisao: z.literal('recusar'), motivo: textoObrigatorio('Escreva o motivo da recusa.', 'no motivo') }),
])

export const situacaoRetirada = z.enum(['aberto', 'pronto_para_decisao', 'aceito', 'recusado'])

export const pedidoRetirada = z.object({
  id,
  situacao: situacaoRetirada,
  quemPediu: z.string(),
  pedidoEm: data,
  motivo: z.string(),
  avisouCoautoresSemConta: z.boolean(),
  prazoManifestacao: data,
  prazoDecisao: data,
  decididoEm: data.nullable(),
  motivoDecisao: z.string().nullable(),
})

export const manifestacao = z.object({ nome: z.string(), texto: z.string(), em: data })

// O que a tela do pedido mostra. O autor vê o pedido e a própria manifestação; só o editor vê as dos coautores.
export const estadoRetirada = z.object({
  papel: z.enum(['autor', 'editor']),
  sufixo: z.string(),
  titulo: z.string(),
  situacaoPublicacao,
  coautoresMembros: z.int(),
  coautoresSemConta: z.int(),
  pedido: pedidoRetirada.nullable(),
  souQuemPediu: z.boolean(),
  possoManifestar: z.boolean(),
  minhaManifestacao: z.string().nullable(),
  manifestacoes: z.array(manifestacao).nullable(),
})

export type EstadoRetirada = z.infer<typeof estadoRetirada>
export type PedidoRetirada = z.infer<typeof pedidoRetirada>

export const EXPLICACAO_RETIRADA =
  'Pedir a retirada não apaga o registro. Se o editor aceitar, o texto completo sai do ar e a página continua com título, autores, data e um aviso de retirada. Os coautores têm 15 dias para se manifestar e o editor decide em até 30 dias.'
export const PEDIDO_JA_ABERTO = 'Já existe um pedido de retirada em andamento para esta publicação.'
export const CONFIRME_AVISO = 'Confirme que avisou os coautores que não têm conta na plataforma.'
export const aguardandoCoautores = (prazo: string) => `Os coautores podem se manifestar até ${dataCurta(prazo)}.`
export const avisoAosCoautores = (nome: string, titulo: string, prazo: string) => `${nome} pediu a retirada de "${titulo}". Você pode se manifestar até ${dataCurta(prazo)}.`
export const avisoDeRecusa = (titulo: string, motivo: string) => `O editor recusou a retirada de "${titulo}". Motivo: ${motivo}`
export const avisoDeAtraso = (titulo: string) => `O pedido de retirada de "${titulo}" passou de 30 dias sem decisão.`
