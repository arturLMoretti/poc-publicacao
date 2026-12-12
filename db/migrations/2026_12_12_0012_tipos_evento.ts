// Lote 2 do plano de implementação (decisão B): lista fechada dos tipos de evento em eventos.tipo,
// que o esquema deixou para a implementação (docs/04-banco.md, pendências). A mesma lista está em
// compartilhado/src/manuscritos.ts (tiposEvento); um teste confere que as duas batem.
// Os tipos cobrem os fluxos de todos os lotes (PRD RF-001 a RF-034): um tipo novo pede migração nova.
import { type Kysely, sql } from 'kysely'

const TIPOS_EVENTO = [
  // Submissão e acompanhamento (RF-001, RF-002, RF-005)
  'submetido',
  'ciencia_dados_publicos',
  // Triagem e revisão (RF-007 a RF-012, RF-034)
  'recebido_pelo_editor',
  'recusado_na_triagem',
  'enviado_para_revisao',
  'revisor_convidado',
  'convite_aceito',
  'convite_recusado',
  'convite_cancelado',
  'convite_vencido',
  'prazo_prorrogado',
  'revisor_dispensado',
  'parecer_entregue',
  'decisao_editor',
  'editor_trocado',
  // Segunda rodada (RF-013 a RF-015)
  'reenviado',
  'nova_versao_conferida',
  // Publicação, correção e retratação (RF-018, RF-023, RF-030)
  'publicado',
  'correcao_publicada',
  'retratado',
  'correcao_autoria_pedida',
  // Retirada (RF-033)
  'retirada_pedida',
  'retirada_manifestacao',
  'retirada_pronta_para_decisao',
  'retirada_aceita',
  'retirada_recusada',
  'retirada_prazo_vencido',
] as const

const lista = TIPOS_EVENTO.map((t) => `'${t}'`).join(', ')

export async function up(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE eventos DROP CONSTRAINT eventos_tipo_check`.execute(db)
  await sql.raw(`ALTER TABLE eventos ADD CONSTRAINT eventos_tipo_check CHECK (tipo IN (${lista}))`).execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE eventos DROP CONSTRAINT eventos_tipo_check`.execute(db)
  await sql`ALTER TABLE eventos ADD CONSTRAINT eventos_tipo_check CHECK (tipo ~ '^[a-z][a-z_]{2,40}$')`.execute(db)
}
