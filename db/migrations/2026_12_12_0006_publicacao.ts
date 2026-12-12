// Publicação e registro: contador_registro, registros, publicacoes, versoes_publicadas,
// textos_publicados, retiradas, manifestacoes_retirada, pedidos_correcao_autoria.
// Esquema do banco v1.0, seção 8.4 (RF-020 a RF-023, RF-033, FL-009).
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE contador_registro (
      ano integer PRIMARY KEY CHECK (ano BETWEEN 2026 AND 9999),
      ultimo integer NOT NULL DEFAULT 0 CHECK (ultimo BETWEEN 0 AND 99999)
    )
  `.execute(db)

  await sql`
    CREATE TABLE registros (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      prefixo text NOT NULL DEFAULT 'REQ' CHECK (prefixo = 'REQ'),
      ano integer NOT NULL CHECK (ano BETWEEN 2026 AND 9999),
      numero integer NOT NULL CHECK (numero BETWEEN 1 AND 99999),
      sufixo text GENERATED ALWAYS AS (ano::text || '.' || lpad(numero::text, 5, '0')) STORED,
      codigo text GENERATED ALWAYS AS (prefixo || '/' || ano::text || '.' || lpad(numero::text, 5, '0')) STORED UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (ano, numero)
    )
  `.execute(db)

  await sql`
    CREATE TABLE publicacoes (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      registro_id uuid NOT NULL UNIQUE REFERENCES registros (id),
      manuscrito_id uuid NOT NULL UNIQUE REFERENCES manuscritos (id),
      revista_id uuid NOT NULL REFERENCES revistas (id) ON DELETE RESTRICT,
      situacao text NOT NULL DEFAULT 'normal' CHECK (situacao IN ('normal', 'corrigida', 'retratada', 'retirada')),
      versao_publicada_atual integer NOT NULL DEFAULT 1 CHECK (versao_publicada_atual >= 1),
      publicada_em timestamptz NOT NULL DEFAULT now(),
      doi text UNIQUE CHECK (doi ~ '^10\\.'),
      doi_registrado_em timestamptz,
      retratada_em timestamptz,
      motivo_retratacao text CHECK (char_length(motivo_retratacao) <= 2000),
      retirada_em timestamptz,
      motivo_retirada text CHECK (char_length(motivo_retirada) <= 2000),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid REFERENCES usuarios (id),
      CHECK (situacao <> 'retratada' OR (retratada_em IS NOT NULL AND motivo_retratacao IS NOT NULL)),
      CHECK (situacao <> 'retirada' OR (retirada_em IS NOT NULL AND motivo_retirada IS NOT NULL))
    )
  `.execute(db)
  await sql`
    ALTER TABLE eventos ADD CONSTRAINT eventos_publicacao_fk
      FOREIGN KEY (publicacao_id) REFERENCES publicacoes (id)
  `.execute(db)

  await sql`
    CREATE TABLE versoes_publicadas (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      publicacao_id uuid NOT NULL REFERENCES publicacoes (id),
      numero integer NOT NULL CHECK (numero >= 1),
      versao_id uuid REFERENCES versoes (id),
      titulo text NOT NULL,
      resumo text,
      resumo_simples text,
      palavras_chave text[],
      licenca text NOT NULL,
      autores jsonb NOT NULL CHECK (jsonb_typeof(autores) = 'array'),
      revista_nome text NOT NULL,
      nota_correcao text CHECK (char_length(nota_correcao) <= 2000),
      publicada_em timestamptz NOT NULL DEFAULT now(),
      publicada_por uuid NOT NULL REFERENCES usuarios (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (publicacao_id, numero),
      CHECK (numero = 1 OR nota_correcao IS NOT NULL)
    )
  `.execute(db)

  // Tabela à parte para a retirada aceita poder apagar o texto (decisão 4, aprovada).
  await sql`
    CREATE TABLE textos_publicados (
      versao_publicada_id uuid PRIMARY KEY REFERENCES versoes_publicadas (id),
      secoes jsonb NOT NULL CHECK (jsonb_typeof(secoes) = 'array'),
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)

  await sql`
    CREATE TABLE retiradas (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      publicacao_id uuid NOT NULL REFERENCES publicacoes (id),
      pedido_por uuid NOT NULL REFERENCES usuarios (id),
      motivo text NOT NULL CHECK (char_length(motivo) <= 2000),
      avisou_coautores_nao_membros boolean NOT NULL,
      situacao text NOT NULL DEFAULT 'aberto'
        CHECK (situacao IN ('aberto', 'pronto_para_decisao', 'aceito', 'recusado')),
      prazo_manifestacao_em timestamptz NOT NULL DEFAULT now() + interval '15 days',
      prazo_decisao_em timestamptz NOT NULL DEFAULT now() + interval '30 days',
      decidido_por uuid REFERENCES usuarios (id),
      decidido_em timestamptz,
      motivo_decisao text CHECK (char_length(motivo_decisao) <= 2000),
      aviso_atraso_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid REFERENCES usuarios (id),
      CHECK ((situacao IN ('aceito', 'recusado')) = (decidido_em IS NOT NULL AND decidido_por IS NOT NULL))
    )
  `.execute(db)
  await sql`
    CREATE UNIQUE INDEX retiradas_uma_em_andamento ON retiradas (publicacao_id)
      WHERE situacao IN ('aberto', 'pronto_para_decisao')
  `.execute(db)

  await sql`
    CREATE TABLE manifestacoes_retirada (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      retirada_id uuid NOT NULL REFERENCES retiradas (id),
      coautor_id uuid NOT NULL REFERENCES usuarios (id),
      texto text NOT NULL CHECK (char_length(texto) <= 2000),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (retirada_id, coautor_id)
    )
  `.execute(db)

  await sql`
    CREATE TABLE pedidos_correcao_autoria (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      publicacao_id uuid NOT NULL REFERENCES publicacoes (id),
      pedido_por uuid NOT NULL REFERENCES usuarios (id),
      descricao text NOT NULL CHECK (char_length(descricao) <= 2000),
      situacao text NOT NULL DEFAULT 'aberto' CHECK (situacao IN ('aberto', 'atendido', 'recusado')),
      resolvido_por uuid REFERENCES usuarios (id),
      resolvido_em timestamptz,
      versao_publicada_id uuid REFERENCES versoes_publicadas (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid REFERENCES usuarios (id),
      CHECK ((situacao = 'aberto') = (resolvido_em IS NULL))
    )
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS pedidos_correcao_autoria`.execute(db)
  await sql`DROP TABLE IF EXISTS manifestacoes_retirada`.execute(db)
  await sql`DROP TABLE IF EXISTS retiradas`.execute(db)
  await sql`DROP TABLE IF EXISTS textos_publicados`.execute(db)
  await sql`DROP TABLE IF EXISTS versoes_publicadas`.execute(db)
  await sql`ALTER TABLE eventos DROP CONSTRAINT IF EXISTS eventos_publicacao_fk`.execute(db)
  await sql`DROP TABLE IF EXISTS publicacoes`.execute(db)
  await sql`DROP TABLE IF EXISTS registros`.execute(db)
  await sql`DROP TABLE IF EXISTS contador_registro`.execute(db)
}
