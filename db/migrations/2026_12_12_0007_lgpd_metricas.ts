// LGPD e métricas: avisos, exportacoes_dados, metricas_diarias, auditoria, expurgos.
// Esquema do banco v1.0, seção 8.5 (RF-024, RF-029, RF-031, RF-032).
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE avisos (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
      tipo text NOT NULL CHECK (tipo ~ '^[a-z][a-z_]{2,40}$'),
      manuscrito_id uuid REFERENCES manuscritos (id) ON DELETE CASCADE,
      publicacao_id uuid REFERENCES publicacoes (id) ON DELETE CASCADE,
      texto text NOT NULL CHECK (char_length(texto) <= 300),
      link text CHECK (link ~ '^/'),
      lido_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)
  await sql`CREATE INDEX avisos_usuario_idx ON avisos (usuario_id, lido_em)`.execute(db)

  await sql`
    CREATE TABLE exportacoes_dados (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      usuario_id uuid NOT NULL REFERENCES usuarios (id),
      situacao text NOT NULL DEFAULT 'pedida' CHECK (situacao IN ('pedida', 'pronta', 'falhou')),
      pedida_em timestamptz NOT NULL DEFAULT now(),
      pronta_em timestamptz,
      caminho_arquivo text,
      expira_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (situacao <> 'pronta' OR (pronta_em IS NOT NULL AND caminho_arquivo IS NOT NULL AND expira_em IS NOT NULL))
    )
  `.execute(db)
  await sql`
    CREATE UNIQUE INDEX exportacoes_uma_pedida ON exportacoes_dados (usuario_id) WHERE situacao = 'pedida'
  `.execute(db)

  // Sem cookie e sem IP: só contagens por dia.
  await sql`
    CREATE TABLE metricas_diarias (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      dia date NOT NULL,
      revista_id uuid REFERENCES revistas (id),
      registro_id uuid REFERENCES registros (id),
      tipo text NOT NULL CHECK (tipo ~ '^[a-z][a-z_]{2,40}$'),
      detalhe text CHECK (char_length(detalhe) <= 100),
      contagem integer NOT NULL DEFAULT 0 CHECK (contagem >= 0),
      CONSTRAINT metricas_diarias_unica UNIQUE NULLS NOT DISTINCT (dia, revista_id, registro_id, tipo, detalhe)
    )
  `.execute(db)

  // Sem chave estrangeira de propósito: aponta para qualquer tabela e continua depois que a linha some.
  await sql`
    CREATE TABLE auditoria (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      tabela text NOT NULL,
      registro_id text NOT NULL,
      acao text NOT NULL CHECK (acao IN ('insert', 'update', 'delete')),
      ator_id uuid,
      colunas text[],
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)
  await sql`CREATE INDEX auditoria_created_idx ON auditoria (created_at)`.execute(db)
  await sql`CREATE INDEX auditoria_registro_idx ON auditoria (tabela, registro_id)`.execute(db)

  await sql`
    CREATE TABLE expurgos (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      tipo text NOT NULL CHECK (tipo IN ('conta', 'manuscrito', 'retirada')),
      alvo_id uuid NOT NULL,
      executado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)
  await sql`CREATE INDEX expurgos_executado_idx ON expurgos (executado_em)`.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS expurgos`.execute(db)
  await sql`DROP TABLE IF EXISTS auditoria`.execute(db)
  await sql`DROP TABLE IF EXISTS metricas_diarias`.execute(db)
  await sql`DROP TABLE IF EXISTS exportacoes_dados`.execute(db)
  await sql`DROP TABLE IF EXISTS avisos`.execute(db)
}
