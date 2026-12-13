// Transições de etapa permitidas (AM-019). Toda mudança de etapa da API passa por aqui; o que não está na tabela
// é recusado com conflito. Reenvio (lote 4) e publicação (lote 5) já estão na tabela para não mudar a regra depois.
import type { Etapa } from '@poc/compartilhado/manuscritos.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { contar } from '../metricas/contar.ts'

export const TRANSICOES = new Map<Etapa, readonly Etapa[]>([
  ['rascunho', ['submetido']],
  ['submetido', ['triagem']],
  ['triagem', ['recusado', 'em_revisao']],
  ['em_revisao', ['decisao_editor', 'aceito', 'revisao_autor', 'recusado']],
  ['decisao_editor', ['em_revisao', 'aceito', 'revisao_autor', 'recusado']],
  ['revisao_autor', ['em_revisao']],
  ['aceito', ['publicado']],
  ['recusado', []],
  ['publicado', []],
])

export const podeMudar = (de: Etapa, para: Etapa) => (TRANSICOES.get(de) ?? []).includes(para)

export async function mudarEtapa(trx: Transacao, m: { id: string; etapa: string }, para: Etapa, prazo: Date | null) {
  const agora = new Date()
  // O banco só aceita as etapas da lista (CHECK da migração 0004).
  if (!podeMudar(m.etapa as Etapa, para)) {
    throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'O manuscrito não está numa etapa que permita esta ação.' }])
  }
  const { revista_id } = await trx
    .updateTable('manuscritos')
    .set({ etapa: para, etapa_desde: agora, prazo_em: prazo, updated_at: agora })
    .where('id', '=', m.id)
    .returning('revista_id')
    .executeTakeFirstOrThrow()
  await contar(trx, { tipo: 'etapa_mudou', revistaId: revista_id, detalhe: `${m.etapa}>${para}` }, agora)
  m.etapa = para
}

const DIA_MS = 24 * 60 * 60 * 1000
export const emDias = (dias: number, desde = new Date()) => new Date(desde.getTime() + dias * DIA_MS)
