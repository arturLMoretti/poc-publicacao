// Métricas de uso sem cookie (ADR-008; fluxos, seção Analytics): contagens por dia e por tipo de evento, sem IP,
// sem cookie e sem id de pessoa. O painel junta as contagens da revista para medir as metas do PRD (seção 2).
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'

export const tiposMetrica = [
  'manuscrito_submetido',
  'etapa_mudou',
  'transparencia_respondida',
  'carta_enviada',
  'convite_respondido',
  'parecer_entregue',
  'decisao_tomada',
  'publicacao_emitida',
  'registro_aberto',
  'citacao_copiada',
  'link_compartilhado',
  'retirada_pedida',
  'retirada_decidida',
] as const
export type TipoMetrica = (typeof tiposMetrica)[number]

// De onde veio quem abriu a página do registro. O endereço de origem só é classificado, nunca gravado.
export const origens = ['direto', 'buscador', 'rede_social', 'outro'] as const
export type Origem = (typeof origens)[number]

// Eventos que a página pública manda pelo script: copiar uma citação e compartilhar o endereço.
export const eventoPublico = z.discriminatedUnion('evento', [
  objetoEstrito({ evento: z.literal('citacao_copiada'), registro: z.string().regex(/^\d{4}\.\d{5}$/), detalhe: z.enum(['abnt', 'apa']) }),
  objetoEstrito({ evento: z.literal('link_compartilhado'), registro: z.string().regex(/^\d{4}\.\d{5}$/), detalhe: z.enum(['menu', 'copiar']) }),
])
export type EventoPublico = z.infer<typeof eventoPublico>

export const DIAS_PADRAO = 90
export const consultaMetricas = z.object({ dias: z.coerce.number().int().min(1).max(366).default(DIAS_PADRAO) })

const qtd = z.number().int().min(0)

export const painelMetricas = z.object({
  desde: z.iso.date(),
  ate: z.iso.date(),
  submetidos: qtd,
  publicacoes: z.object({ emitidas: qtd, comResumoSimples: qtd, compartilhadas: qtd }),
  aberturas: z.object({ direto: qtd, buscador: qtd, rede_social: qtd, outro: qtd }),
  citacoes: z.object({ copiadas: qtd, baixadas: qtd }),
  transparencia: z.object({ sim: qtd, nao: qtd }),
  cartas: z.object({ enviadas: qtd, comPontoSemResposta: qtd, comPontoLigado: qtd }),
  pareceres: z.object({ noPrazo: qtd, atrasados: qtd }),
  convites: z.object({ aceitos: qtd, recusados: qtd }),
  retiradas: z.object({ pedidas: qtd, aceitas: qtd, recusadas: qtd }),
})
export type PainelMetricas = z.infer<typeof painelMetricas>

// Percentual inteiro, ou null quando ainda não há nada para medir.
export const percentual = (parte: number, total: number) => (total === 0 ? null : Math.round((parte / total) * 100))

// Pergunta ao autor quando o manuscrito chega a Publicado ou Recusado (PRD seção 2, meta de transparência).
export const PERGUNTA_TRANSPARENCIA = 'Você soube em que pé estava o artigo durante o processo?'
export const pedidoTransparencia = objetoEstrito({ resposta: z.enum(['sim', 'nao']) })
