// Grupo Contas: usuarios, sessoes, contas, verificacoes, convites_entrada.
// Esquema do banco v1.0, seção 8.1. As tabelas do better-auth usam estes nomes pelo modelName e pelo fields da biblioteca.
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE usuarios (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      nome text CHECK (char_length(nome) BETWEEN 2 AND 120),
      email citext UNIQUE,
      email_verificado boolean NOT NULL DEFAULT false,
      papel text NOT NULL DEFAULT 'membro' CHECK (papel IN ('membro', 'admin', 'removido')),
      afiliacao text CHECK (char_length(afiliacao) <= 200),
      orcid text CHECK (orcid ~ '^\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$'),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz,
      updated_by uuid REFERENCES usuarios (id),
      -- Conta ativa tem nome e e-mail; conta excluída fica só com id, papel e deleted_at (seção 5).
      CONSTRAINT usuarios_ativo_ou_removido CHECK (
        (papel <> 'removido' AND nome IS NOT NULL AND email IS NOT NULL)
        OR (papel = 'removido' AND nome IS NULL AND email IS NULL AND afiliacao IS NULL
            AND orcid IS NULL AND deleted_at IS NOT NULL)
      )
    )
  `.execute(db)

  await sql`
    CREATE TABLE sessoes (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
      token text NOT NULL UNIQUE,
      expira_em timestamptz NOT NULL,
      ip text,
      navegador text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      -- Decisão 3 (aprovada): IP e navegador não são gravados. A API apaga os dois antes de salvar a sessão.
      CONSTRAINT sessoes_sem_ip_nem_navegador CHECK (ip IS NULL AND navegador IS NULL)
    )
  `.execute(db)
  await sql`CREATE INDEX sessoes_usuario_idx ON sessoes (usuario_id)`.execute(db)
  await sql`CREATE INDEX sessoes_expira_idx ON sessoes (expira_em)`.execute(db)

  await sql`
    CREATE TABLE contas (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
      conta_id text NOT NULL,
      provedor text NOT NULL CHECK (provedor = 'credential'),
      senha_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (usuario_id, provedor)
    )
  `.execute(db)

  await sql`
    CREATE TABLE verificacoes (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      identificador text NOT NULL,
      valor text NOT NULL,
      expira_em timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)
  await sql`CREATE INDEX verificacoes_identificador_idx ON verificacoes (identificador)`.execute(db)

  await sql`
    CREATE TABLE convites_entrada (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      email citext NOT NULL,
      token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
      papel text NOT NULL DEFAULT 'membro' CHECK (papel IN ('membro', 'admin')),
      criado_por uuid NOT NULL REFERENCES usuarios (id),
      expira_em timestamptz NOT NULL,
      usado_em timestamptz,
      usuario_id uuid REFERENCES usuarios (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS convites_entrada`.execute(db)
  await sql`DROP TABLE IF EXISTS verificacoes`.execute(db)
  await sql`DROP TABLE IF EXISTS contas`.execute(db)
  await sql`DROP TABLE IF EXISTS sessoes`.execute(db)
  await sql`DROP TABLE IF EXISTS usuarios`.execute(db)
}
