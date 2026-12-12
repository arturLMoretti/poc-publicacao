// Grupo Revistas: revistas, editores_revista, membros_revista, roteiros_secao.
// Esquema do banco v1.0, seção 8.2 (RF-026, RF-034, P7).
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE revistas (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      sigla citext NOT NULL UNIQUE CHECK (sigla ~ '^[A-Z0-9]{2,12}$'),
      nome text NOT NULL CHECK (char_length(nome) BETWEEN 2 AND 200),
      descricao text,
      area text,
      licenca_padrao text NOT NULL DEFAULT 'CC-BY-4.0',
      prazo_triagem_dias integer NOT NULL DEFAULT 7 CHECK (prazo_triagem_dias > 0),
      prazo_aceite_dias integer NOT NULL DEFAULT 5 CHECK (prazo_aceite_dias > 0),
      prazo_parecer_dias integer NOT NULL DEFAULT 21 CHECK (prazo_parecer_dias > 0),
      prazo_resposta_autor_dias integer NOT NULL DEFAULT 30 CHECK (prazo_resposta_autor_dias > 0),
      situacao text NOT NULL DEFAULT 'ativa' CHECK (situacao IN ('ativa', 'encerrada')),
      encerrada_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid REFERENCES usuarios (id),
      CHECK ((situacao = 'encerrada') = (encerrada_em IS NOT NULL))
    )
  `.execute(db)

  await sql`
    CREATE TABLE editores_revista (
      revista_id uuid NOT NULL REFERENCES revistas (id),
      usuario_id uuid NOT NULL REFERENCES usuarios (id),
      adicionado_por uuid NOT NULL REFERENCES usuarios (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (revista_id, usuario_id)
    )
  `.execute(db)
  await sql`CREATE INDEX editores_revista_usuario_idx ON editores_revista (usuario_id)`.execute(db)

  // Decisão 6 (aprovada): qualquer membro submete; a tabela já aceita o modo "só autores da revista".
  await sql`
    CREATE TABLE membros_revista (
      revista_id uuid NOT NULL REFERENCES revistas (id),
      usuario_id uuid NOT NULL REFERENCES usuarios (id),
      papel text NOT NULL CHECK (papel IN ('revisor', 'autor')),
      adicionado_por uuid NOT NULL REFERENCES usuarios (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (revista_id, usuario_id, papel)
    )
  `.execute(db)
  await sql`CREATE INDEX membros_revista_usuario_idx ON membros_revista (usuario_id)`.execute(db)

  await sql`
    CREATE TABLE roteiros_secao (
      revista_id uuid NOT NULL REFERENCES revistas (id),
      secao text NOT NULL,
      orientacao text NOT NULL CHECK (char_length(orientacao) <= 2000),
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid REFERENCES usuarios (id),
      PRIMARY KEY (revista_id, secao)
    )
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS roteiros_secao`.execute(db)
  await sql`DROP TABLE IF EXISTS membros_revista`.execute(db)
  await sql`DROP TABLE IF EXISTS editores_revista`.execute(db)
  await sql`DROP TABLE IF EXISTS revistas`.execute(db)
}
