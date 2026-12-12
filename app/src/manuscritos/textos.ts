// Textos do acompanhamento (FL-002): nome de cada etapa, com quem ela está, eventos da linha do tempo e atraso.
import type { Etapa, Evento, ManuscritoResumo } from '@poc/compartilhado/manuscritos.ts'

const ETAPAS = new Map<Etapa, string>([
  ['rascunho', 'Rascunho'],
  ['submetido', 'Submetido'],
  ['triagem', 'Em triagem'],
  ['em_revisao', 'Em revisão'],
  ['decisao_editor', 'Aguardando decisão'],
  ['revisao_autor', 'Em revisão pelo autor'],
  ['aceito', 'Aceito'],
  ['recusado', 'Recusado'],
  ['publicado', 'Publicado'],
])
export const rotuloEtapa = (etapa: Etapa) => ETAPAS.get(etapa) ?? etapa

const COM_QUEM = new Map<Etapa, string>([
  ['submetido', 'com o editor'],
  ['triagem', 'com o editor'],
  ['em_revisao', 'com os revisores'],
  ['decisao_editor', 'com o editor'],
  ['aceito', 'com o editor'],
])

// Etapas que ainda andam: só nelas há prazo e atraso.
const FINAIS: Etapa[] = ['recusado', 'publicado']

function comQuem(etapa: Etapa, souAutor: boolean) {
  if (etapa === 'rascunho' || etapa === 'revisao_autor') return souAutor ? 'com você' : 'com o autor'
  return COM_QUEM.get(etapa)
}

export const dataDia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

// "Em revisão desde 02/12/2026 · com os revisores · prazo 23/12/2026"
export function linhaDaEtapa(m: ManuscritoResumo, souAutor: boolean) {
  const partes = [`${rotuloEtapa(m.etapa)} desde ${dataDia(m.etapaDesde)}`, comQuem(m.etapa, souAutor)]
  if (m.prazoEm && !FINAIS.includes(m.etapa)) partes.push(`prazo ${dataDia(m.prazoEm)}`)
  return partes.filter(Boolean).join(' · ')
}

const DIA_MS = 24 * 60 * 60 * 1000

// Dias de atraso, ou null quando o prazo não venceu (RF-005: o atraso aparece para autor, editor e revisor).
export function diasDeAtraso(m: Pick<ManuscritoResumo, 'prazoEm' | 'etapa'>, agora = Date.now()): number | null {
  if (!m.prazoEm || FINAIS.includes(m.etapa)) return null
  const passou = agora - Date.parse(m.prazoEm)
  return passou > 0 ? Math.max(1, Math.floor(passou / DIA_MS)) : null
}

const EVENTOS = new Map<Evento['tipo'], string>([
  ['ciencia_dados_publicos', 'Aviso de dados públicos confirmado'],
  ['recebido_pelo_editor', 'Recebido pelo editor'],
  ['recusado_na_triagem', 'Recusado na triagem'],
  ['enviado_para_revisao', 'Enviado para revisão'],
  ['revisor_convidado', 'Revisor convidado'],
  ['convite_aceito', 'Convite de revisão aceito'],
  ['convite_recusado', 'Um convite de revisão foi recusado'],
  ['convite_cancelado', 'Convite de revisão cancelado'],
  ['convite_vencido', 'Convite de revisão venceu'],
  ['prazo_prorrogado', 'Prazo prorrogado'],
  ['revisor_dispensado', 'Revisor dispensado'],
  ['parecer_entregue', 'Parecer entregue'],
  ['decisao_editor', 'Decisão do editor'],
  ['editor_trocado', 'Outro editor assumiu'],
  ['nova_versao_conferida', 'Nova versão conferida'],
  ['publicado', 'Publicado'],
  ['correcao_publicada', 'Correção publicada'],
  ['retratado', 'Retratação'],
  ['correcao_autoria_pedida', 'Correção de autoria pedida'],
  ['retirada_pedida', 'Retirada pedida'],
  ['retirada_manifestacao', 'Manifestação sobre a retirada'],
  ['retirada_pronta_para_decisao', 'Retirada pronta para decisão'],
  ['retirada_aceita', 'Retirada aceita'],
  ['retirada_recusada', 'Retirada recusada'],
  ['retirada_prazo_vencido', 'Prazo da retirada venceu'],
])

export function rotuloEvento(e: Evento) {
  if (e.tipo === 'submetido') return `Submetido (V${e.versao ?? 1})`
  if (e.tipo === 'reenviado') return `Reenviado (V${e.versao ?? ''})`
  return EVENTOS.get(e.tipo) ?? e.tipo
}

const PAPEIS = new Map<Evento['papel'], string>([
  ['autor', 'Autor'],
  ['editor', 'Editor'],
  ['admin', 'Admin'],
  ['sistema', 'Sistema'],
])

// O revisor aparece só pelo número (RF-006).
export const rotuloPapel = (e: Evento) => (e.papel === 'revisor' ? `Revisor ${e.numeroRevisor ?? ''}`.trim() : (PAPEIS.get(e.papel) ?? e.papel))
