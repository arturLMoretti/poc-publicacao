// Manuscrito: manuscritos, autores_manuscrito, versoes, acesso, eventos.
// Esquema do banco v1.0, seção 8.3.
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE manuscritos (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      revista_id uuid NOT NULL REFERENCES revistas (id) ON DELETE RESTRICT,
      criado_por uuid NOT NULL REFERENCES usuarios (id),
      etapa text NOT NULL DEFAULT 'rascunho' CHECK (etapa IN (
        'rascunho', 'submetido', 'triagem', 'em_revisao', 'decisao_editor',
        'revisao_autor', 'aceito', 'recusado', 'publicado')),
      etapa_desde timestamptz NOT NULL DEFAULT now(),
      prazo_em timestamptz,
      versao_atual integer NOT NULL DEFAULT 0 CHECK (versao_atual >= 0),
      rodada_atual integer NOT NULL DEFAULT 0 CHECK (rodada_atual >= 0),
      texto_em_edicao jsonb CHECK (texto_em_edicao IS NULL OR jsonb_typeof(texto_em_edicao) = 'array'),
      titulo text NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 300),
      resumo text CHECK (char_length(resumo) <= 3000),
      palavras_chave text[] CHECK (cardinality(palavras_chave) <= 8),
      licenca text NOT NULL,
      declaracao_conflito_autores text CHECK (char_length(declaracao_conflito_autores) <= 1000),
      resumo_simples text CHECK (char_length(resumo_simples) <= 600),
      ciencia_dados_publicos_em timestamptz,
      transparencia_respondida_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz,
      updated_by uuid REFERENCES usuarios (id)
    )
  `.execute(db)
  await sql`CREATE INDEX manuscritos_revista_etapa_idx ON manuscritos (revista_id, etapa)`.execute(db)
  await sql`CREATE INDEX manuscritos_criado_por_idx ON manuscritos (criado_por)`.execute(db)

  // Decisão 5 (aprovada): coautor membro que exclui a conta fica na lista com usuario_id vazio.
  await sql`
    CREATE TABLE autores_manuscrito (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      manuscrito_id uuid NOT NULL REFERENCES manuscritos (id) ON DELETE CASCADE,
      ordem integer NOT NULL CHECK (ordem >= 1),
      usuario_id uuid REFERENCES usuarios (id),
      nome text NOT NULL CHECK (char_length(nome) BETWEEN 2 AND 120),
      afiliacao text CHECK (char_length(afiliacao) <= 200),
      orcid text CHECK (orcid ~ '^\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$'),
      correspondente boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT autores_ordem_unica UNIQUE (manuscrito_id, ordem) DEFERRABLE INITIALLY IMMEDIATE,
      CONSTRAINT correspondente_com_conta CHECK (NOT correspondente OR usuario_id IS NOT NULL)
    )
  `.execute(db)
  await sql`
    CREATE UNIQUE INDEX autores_um_correspondente ON autores_manuscrito (manuscrito_id) WHERE correspondente
  `.execute(db)
  await sql`CREATE INDEX autores_usuario_idx ON autores_manuscrito (usuario_id)`.execute(db)

  await sql`
    CREATE TABLE versoes (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      manuscrito_id uuid NOT NULL REFERENCES manuscritos (id),
      numero integer NOT NULL CHECK (numero >= 1),
      secoes jsonb NOT NULL CHECK (jsonb_typeof(secoes) = 'array'),
      titulo text NOT NULL,
      resumo text,
      palavras_chave text[],
      licenca text NOT NULL,
      declaracao_conflito_autores text,
      resumo_simples text,
      autores jsonb NOT NULL CHECK (jsonb_typeof(autores) = 'array'),
      resumo_mudancas text,
      hash_sha256 text NOT NULL CHECK (hash_sha256 ~ '^[0-9a-f]{64}$'),
      enviada_por uuid NOT NULL REFERENCES usuarios (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (manuscrito_id, numero),
      CHECK (numero = 1 OR resumo_mudancas IS NOT NULL)
    )
  `.execute(db)

  await sql`
    CREATE TABLE acesso (
      manuscrito_id uuid NOT NULL REFERENCES manuscritos (id),
      usuario_id uuid NOT NULL REFERENCES usuarios (id),
      papel text NOT NULL CHECK (papel IN ('autor', 'editor', 'revisor')),
      numero_revisor integer CHECK (numero_revisor >= 1),
      concedido_por uuid NOT NULL REFERENCES usuarios (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      revogado_em timestamptz,
      PRIMARY KEY (manuscrito_id, usuario_id, papel),
      UNIQUE (manuscrito_id, numero_revisor),
      CHECK ((papel = 'revisor') = (numero_revisor IS NOT NULL))
    )
  `.execute(db)
  await sql`CREATE INDEX acesso_usuario_idx ON acesso (usuario_id)`.execute(db)

  // A lista fechada de tipos fica no código da API (zod) até o RF-019 ser implementado;
  // a migração que fixar a lista troca este CHECK de formato por um CHECK com os valores.
  await sql`
    CREATE TABLE eventos (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      manuscrito_id uuid REFERENCES manuscritos (id),
      publicacao_id uuid,
      tipo text NOT NULL CHECK (tipo ~ '^[a-z][a-z_]{2,40}$'),
      papel_ator text NOT NULL CHECK (papel_ator IN ('autor', 'editor', 'revisor', 'admin', 'sistema')),
      ator_id uuid REFERENCES usuarios (id),
      numero_revisor integer,
      versao_numero integer,
      rodada_numero integer,
      motivo text CHECK (char_length(motivo) <= 500),
      visivel_para text[] NOT NULL CHECK (visivel_para <@ ARRAY['autor', 'editor', 'revisor', 'admin']),
      dados jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (manuscrito_id IS NOT NULL OR publicacao_id IS NOT NULL)
    )
  `.execute(db)
  await sql`CREATE INDEX eventos_manuscrito_idx ON eventos (manuscrito_id, created_at)`.execute(db)
  await sql`CREATE INDEX eventos_publicacao_idx ON eventos (publicacao_id, created_at)`.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS eventos`.execute(db)
  await sql`DROP TABLE IF EXISTS acesso`.execute(db)
  await sql`DROP TABLE IF EXISTS versoes`.execute(db)
  await sql`DROP TABLE IF EXISTS autores_manuscrito`.execute(db)
  await sql`DROP TABLE IF EXISTS manuscritos`.execute(db)
}
