// Base: extensão citext, papéis do banco e funções comuns.
// Esquema do banco v1.0, seções 1 e 3. PostgreSQL 18 (uuidv7() é nativo).
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`CREATE EXTENSION IF NOT EXISTS citext`.execute(db)

  // req_api: usuário da API (o LOGIN e a senha são ligados pelo script de implantação, fora do repositório).
  // req_expurgo: sem login, dono das funções de expurgo e de retirada.
  // Quem roda as migrações é o req_dono.
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'req_api') THEN
        CREATE ROLE req_api NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'req_expurgo') THEN
        CREATE ROLE req_expurgo NOLOGIN;
      END IF;
    END
    $$
  `.execute(db)
  // O req_dono precisa poder entregar as funções de expurgo ao req_expurgo (ALTER FUNCTION ... OWNER),
  // sem herdar os privilégios dele.
  await sql`GRANT req_expurgo TO CURRENT_USER WITH INHERIT FALSE, SET TRUE`.execute(db)

  // Quem fez a mudança: a API faz SET LOCAL req.ator = '<uuid>' em cada transação.
  await sql`
    CREATE FUNCTION req_ator() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$ SELECT nullif(current_setting('req.ator', true), '')::uuid $$
  `.execute(db)

  await sql`
    CREATE FUNCTION definir_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      NEW.updated_at := now();
      RETURN NEW;
    END
    $$
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP FUNCTION IF EXISTS definir_updated_at()`.execute(db)
  await sql`DROP FUNCTION IF EXISTS req_ator()`.execute(db)
  await sql`DROP ROLE IF EXISTS req_expurgo`.execute(db)
  await sql`DROP ROLE IF EXISTS req_api`.execute(db)
  await sql`DROP EXTENSION IF EXISTS citext`.execute(db)
}
