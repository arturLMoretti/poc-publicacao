// Permissões dos papéis req_api e req_expurgo. Esquema do banco v1.0, seção 3 ("Três papéis no banco").
import { type Kysely, sql } from 'kysely'

// req_api: tabelas de trabalho, com o que cada uma permite.
const API: ReadonlyArray<readonly [string, string]> = [
  ['usuarios', 'SELECT, INSERT, UPDATE'],
  ['sessoes', 'SELECT, INSERT, UPDATE, DELETE'],
  ['contas', 'SELECT, INSERT, UPDATE, DELETE'],
  ['verificacoes', 'SELECT, INSERT, UPDATE, DELETE'],
  ['convites_entrada', 'SELECT, INSERT, UPDATE, DELETE'],
  ['revistas', 'SELECT, INSERT, UPDATE, DELETE'],
  ['editores_revista', 'SELECT, INSERT, DELETE'],
  ['membros_revista', 'SELECT, INSERT, DELETE'],
  ['roteiros_secao', 'SELECT, INSERT, UPDATE, DELETE'],
  ['manuscritos', 'SELECT, INSERT, UPDATE'],
  ['autores_manuscrito', 'SELECT, INSERT, UPDATE, DELETE'],
  ['acesso', 'SELECT, INSERT, UPDATE'],
  ['rodadas', 'SELECT, INSERT, UPDATE'],
  ['convites_revisao', 'SELECT, INSERT, UPDATE'],
  ['pareceres', 'SELECT, INSERT, UPDATE, DELETE'],
  ['notas_editor', 'SELECT, INSERT, UPDATE, DELETE'],
  ['pontos', 'SELECT, INSERT, UPDATE, DELETE'],
  ['atendimentos_ponto', 'SELECT, INSERT, UPDATE, DELETE'],
  ['cartas_resposta', 'SELECT, INSERT, UPDATE, DELETE'],
  ['respostas_ponto', 'SELECT, INSERT, UPDATE, DELETE'],
  ['contador_registro', 'SELECT, INSERT, UPDATE'],
  ['publicacoes', 'SELECT, INSERT, UPDATE'],
  ['retiradas', 'SELECT, INSERT, UPDATE'],
  ['manifestacoes_retirada', 'SELECT, INSERT'],
  ['pedidos_correcao_autoria', 'SELECT, INSERT, UPDATE'],
  ['avisos', 'SELECT, INSERT, UPDATE, DELETE'],
  ['exportacoes_dados', 'SELECT, INSERT, UPDATE, DELETE'],
  ['metricas_diarias', 'SELECT, INSERT, UPDATE'],
  // Só inserção.
  ['registros', 'SELECT, INSERT'],
  ['versoes', 'SELECT, INSERT'],
  ['eventos', 'SELECT, INSERT'],
  ['versoes_publicadas', 'SELECT, INSERT'],
  ['textos_publicados', 'SELECT, INSERT'],
  ['expurgos', 'SELECT'],
]

// req_expurgo: lê tudo o que apaga, apaga, e muda só o necessário para anonimizar e retirar.
const EXPURGO_DELETE = [
  'sessoes', 'contas', 'verificacoes', 'convites_entrada', 'avisos', 'exportacoes_dados', 'editores_revista',
  'membros_revista', 'respostas_ponto', 'cartas_resposta', 'atendimentos_ponto', 'pontos', 'notas_editor',
  'pareceres', 'convites_revisao', 'rodadas', 'eventos', 'acesso', 'autores_manuscrito', 'versoes',
  'manuscritos', 'textos_publicados', 'auditoria', 'expurgos',
] as const
const EXPURGO_UPDATE = ['usuarios', 'autores_manuscrito', 'publicacoes', 'convites_revisao'] as const
const EXPURGO_SELECT = [
  ...EXPURGO_DELETE, 'usuarios', 'publicacoes', 'versoes_publicadas', 'retiradas', 'revistas',
] as const

const FUNCOES_API = [
  'proximo_registro(integer)', 'expurgar_manuscrito(uuid)', 'excluir_conta(uuid)',
  'aplicar_retirada(uuid)', 'expurgar_vencidos()', 'refazer_expurgos()',
] as const
// Chamadas de dentro dos gatilhos e das funções; precisam de EXECUTE para quem dispara.
const FUNCOES_APOIO = [
  'req_ator()', 'manuscrito_publicado(uuid)', 'exigir_expurgo(uuid, text)', 'manuscrito_do_parecer(uuid)',
  'registrar_expurgo(text, uuid)',
] as const

export async function up(db: Kysely<any>): Promise<void> {
  await sql`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC`.execute(db)
  // Só as nossas funções; as do citext continuam abertas, porque os operadores dependem delas.
  for (const f of [...FUNCOES_API, ...FUNCOES_APOIO]) {
    await sql`REVOKE EXECUTE ON FUNCTION ${sql.raw(f)} FROM PUBLIC`.execute(db)
  }
  await sql`GRANT USAGE ON SCHEMA public TO req_api, req_expurgo`.execute(db)

  for (const [t, privs] of API) {
    await sql`GRANT ${sql.raw(privs)} ON ${sql.table(t)} TO req_api`.execute(db)
  }
  for (const t of new Set(EXPURGO_SELECT)) {
    await sql`GRANT SELECT ON ${sql.table(t)} TO req_expurgo`.execute(db)
  }
  for (const t of EXPURGO_DELETE) {
    await sql`GRANT DELETE ON ${sql.table(t)} TO req_expurgo`.execute(db)
  }
  for (const t of EXPURGO_UPDATE) {
    await sql`GRANT UPDATE ON ${sql.table(t)} TO req_expurgo`.execute(db)
  }
  await sql`GRANT INSERT ON expurgos, avisos TO req_expurgo`.execute(db)

  for (const f of FUNCOES_API) {
    await sql`GRANT EXECUTE ON FUNCTION ${sql.raw(f)} TO req_api`.execute(db)
  }
  for (const f of FUNCOES_APOIO) {
    await sql`GRANT EXECUTE ON FUNCTION ${sql.raw(f)} TO req_api, req_expurgo`.execute(db)
  }
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM req_api, req_expurgo`.execute(db)
  for (const f of [...FUNCOES_API, ...FUNCOES_APOIO]) {
    await sql`REVOKE EXECUTE ON FUNCTION ${sql.raw(f)} FROM req_api, req_expurgo`.execute(db)
    // Devolve o padrão do PostgreSQL.
    await sql`GRANT EXECUTE ON FUNCTION ${sql.raw(f)} TO PUBLIC`.execute(db)
  }
  await sql`REVOKE USAGE ON SCHEMA public FROM req_api, req_expurgo`.execute(db)
}
