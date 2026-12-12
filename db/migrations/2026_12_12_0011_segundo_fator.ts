// Lote 0b do plano de implementação (decisão B): segundo fator, troca de senha por link e o primeiro admin.
// - segundo_fator: tabela do plugin twoFactor do better-auth, com os nomes em português pelo fields da biblioteca.
//   O segredo do app autenticador e os códigos de recuperação chegam aqui criptografados pelo better-auth.
// - usuarios.segundo_fator_ativo: campo que o plugin liga quando a pessoa confirma o primeiro código.
// - trocas_senha: link de troca de senha que o admin gera (AM-003, AM-004). Só o hash SHA-256 do token,
//   uso único, 24 horas, e auditado, para que gerar o link fique registrado com quem gerou.
// - convites_entrada.criado_por pode ser nulo só no convite de admin, que o comando criar-admin gera na VM
//   antes de existir qualquer conta (decisão C).
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE usuarios ADD COLUMN segundo_fator_ativo boolean NOT NULL DEFAULT false`.execute(db)

  await sql`
    CREATE TABLE segundo_fator (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      usuario_id uuid NOT NULL UNIQUE REFERENCES usuarios (id) ON DELETE CASCADE,
      segredo text NOT NULL,
      codigos_recuperacao text NOT NULL,
      verificado boolean NOT NULL DEFAULT false,
      falhas integer NOT NULL DEFAULT 0 CHECK (falhas >= 0),
      bloqueado_ate timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)

  await sql`
    CREATE TABLE trocas_senha (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
      criado_por uuid NOT NULL REFERENCES usuarios (id),
      expira_em timestamptz NOT NULL,
      usado_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (expira_em <= created_at + interval '24 hours')
    )
  `.execute(db)
  await sql`CREATE INDEX trocas_senha_usuario_idx ON trocas_senha (usuario_id)`.execute(db)

  await sql`ALTER TABLE convites_entrada ALTER COLUMN criado_por DROP NOT NULL`.execute(db)
  await sql`
    ALTER TABLE convites_entrada ADD CONSTRAINT convites_sem_autor_so_admin
    CHECK (criado_por IS NOT NULL OR papel = 'admin')
  `.execute(db)
  await sql`
    ALTER TABLE convites_entrada ADD CONSTRAINT convites_ate_7_dias
    CHECK (expira_em <= created_at + interval '7 days')
  `.execute(db)

  for (const t of ['segundo_fator', 'trocas_senha']) {
    await sql`
      CREATE TRIGGER a_updated_at BEFORE UPDATE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION definir_updated_at()
    `.execute(db)
    await sql`
      CREATE TRIGGER z_auditar AFTER INSERT OR UPDATE OR DELETE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION auditar()
    `.execute(db)
  }

  await sql`GRANT SELECT, INSERT, UPDATE, DELETE ON segundo_fator TO req_api`.execute(db)
  await sql`GRANT SELECT, INSERT, UPDATE ON trocas_senha TO req_api`.execute(db)
  // A exclusão de conta (lote 8) apaga as duas.
  await sql`GRANT SELECT, DELETE ON segundo_fator, trocas_senha TO req_expurgo`.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DELETE FROM convites_entrada WHERE criado_por IS NULL`.execute(db)
  await sql`ALTER TABLE convites_entrada DROP CONSTRAINT IF EXISTS convites_ate_7_dias`.execute(db)
  await sql`ALTER TABLE convites_entrada DROP CONSTRAINT IF EXISTS convites_sem_autor_so_admin`.execute(db)
  await sql`ALTER TABLE convites_entrada ALTER COLUMN criado_por SET NOT NULL`.execute(db)
  await sql`DROP TABLE IF EXISTS trocas_senha`.execute(db)
  await sql`DROP TABLE IF EXISTS segundo_fator`.execute(db)
  await sql`ALTER TABLE usuarios DROP COLUMN IF EXISTS segundo_fator_ativo`.execute(db)
}
