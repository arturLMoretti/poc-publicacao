// Textos da revisão: nomes de recomendação, tipo de ponto, seção e alerta de conflito, e há quantos dias algo está parado.
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { ROTULO_RECOMENDACAO, type Candidato, type ConviteEditor, type Recomendacao, type TipoPonto } from '@poc/compartilhado/revisao.ts'
import { dataCurta } from '@/gestao/lista'

export const rotuloRecomendacao = (r: Recomendacao | null) => (r ? (ROTULO_RECOMENDACAO.get(r) ?? r) : 'Sem recomendação')
export const opcoesRecomendacao = [...ROTULO_RECOMENDACAO].map(([valor, nome]) => ({ valor, nome }))

// Frase ao autor quando a decisão encerra a avaliação (FL-003). Revisão menor ou maior tem a linha do reenvio.
const FRASES_DA_DECISAO = new Map<Recomendacao, string>([
  ['aceitar', 'Seu manuscrito foi aceito. O editor vai publicá-lo e emitir o registro.'],
  ['recusar', 'Seu manuscrito não foi aceito nesta revista. Veja a mensagem do editor e os pareceres.'],
])
export const fraseDaDecisao = (r: Recomendacao | null) => (r ? (FRASES_DA_DECISAO.get(r) ?? null) : null)

const TIPOS = new Map<TipoPonto, string>([
  ['maior', 'Ponto maior'],
  ['menor', 'Ponto menor'],
  ['duvida', 'Dúvida'],
  ['elogio', 'Elogio'],
])
export const rotuloTipo = (t: TipoPonto) => TIPOS.get(t) ?? t
export const opcoesTipo = [...TIPOS].map(([valor, nome]) => ({ valor, nome }))

const SECOES = new Map<string, string>(MODELO_SECOES.map((s) => [s.chave, s.titulo]))
export const nomeSecao = (chave: string) => SECOES.get(chave) ?? chave
export const opcoesSecao = MODELO_SECOES.map((s) => ({ valor: s.chave, nome: s.titulo }))

const ALERTAS = new Map<NonNullable<Candidato['alerta']>, string>([
  ['mesma_afiliacao', 'Mesma afiliação de um autor'],
  ['coautoria_anterior', 'Já assinou um trabalho com um autor'],
  ['ambos', 'Mesma afiliação e coautoria anterior com um autor'],
])
export const rotuloAlerta = (a: Candidato['alerta']) => (a ? (ALERTAS.get(a) ?? a) : null)

const DIA_MS = 24 * 60 * 60 * 1000
export const diasParado = (desde: string, agora = Date.now()) => Math.max(0, Math.floor((agora - Date.parse(desde)) / DIA_MS))
export const textoParado = (desde: string, agora = Date.now()) => {
  const dias = diasParado(desde, agora)
  if (dias === 0) return 'Nesta etapa desde hoje'
  return `Parado há ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

export const horaCurta = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })

// "Convite enviado a {nome}. Prazo para aceitar: {data}." (FL-007), a partir do convite pendente que acabou de nascer.
export function textoConviteEnviado(convites: ConviteEditor[], revisorId: string) {
  const c = convites.find((x) => x.revisor.id === revisorId && x.situacao === 'pendente')
  if (!c) return 'Convite enviado.'
  return c.prazoAceiteEm ? `Convite enviado a ${c.revisor.nome}. Prazo para aceitar: ${dataCurta(c.prazoAceiteEm)}.` : `Convite enviado a ${c.revisor.nome}.`
}
