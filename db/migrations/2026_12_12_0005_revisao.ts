// Revisão: rodadas, convites_revisao, pareceres, notas_editor, pontos, atendimentos_ponto,
// cartas_resposta, respostas_ponto. Esquema do banco v1.0, seção 8.3 (RF-008 a RF-014).
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE rodadas (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      manuscrito_id uuid NOT NULL REFERENCES manuscritos (id),
      numero integer NOT NULL CHECK (numero >= 1),
      versao_id uuid NOT NULL REFERENCES versoes (id),
      aberta_em timestamptz NOT NULL DEFAULT now(),
      decisao text CHECK (decisao IN ('aceitar', 'revisao_menor', 'revisao_maior', 'recusar')),
      mensagem_decisao text CHECK (char_length(mensagem_decisao) <= 5000),
      decidida_por uuid REFERENCES usuarios (id),
      decidida_em timestamptz,
      prazo_resposta_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (manuscrito_id, numero),
      CHECK ((decisao IS NULL) = (decidida_em IS NULL)),
      CHECK ((decisao IS NULL) = (decidida_por IS NULL))
    )
  `.execute(db)

  // Decisão 1 (aprovada): alerta_conflito guarda o motivo do alerta (mesma afiliação ou coautoria anterior).
  await sql`
    CREATE TABLE convites_revisao (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      rodada_id uuid NOT NULL REFERENCES rodadas (id),
      revisor_id uuid NOT NULL REFERENCES usuarios (id),
      convidado_por uuid NOT NULL REFERENCES usuarios (id),
      situacao text NOT NULL DEFAULT 'pendente'
        CHECK (situacao IN ('pendente', 'aceito', 'recusado', 'cancelado')),
      prazo_aceite_em timestamptz,
      prazo_parecer_em timestamptz,
      respondido_em timestamptz,
      tem_conflito boolean,
      descricao_conflito text CHECK (char_length(descricao_conflito) <= 1000),
      motivo_recusa text CHECK (char_length(motivo_recusa) <= 500),
      motivo_cancelamento text CHECK (char_length(motivo_cancelamento) <= 500),
      alerta_conflito text CHECK (alerta_conflito IN ('mesma_afiliacao', 'coautoria_anterior', 'ambos')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid REFERENCES usuarios (id),
      UNIQUE (rodada_id, revisor_id)
    )
  `.execute(db)
  await sql`CREATE INDEX convites_revisao_revisor_idx ON convites_revisao (revisor_id, situacao)`.execute(db)

  await sql`
    CREATE TABLE pareceres (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      convite_id uuid NOT NULL UNIQUE REFERENCES convites_revisao (id) ON DELETE CASCADE,
      resumo_trabalho text CHECK (char_length(resumo_trabalho) <= 5000),
      pontos_maiores text CHECK (char_length(pontos_maiores) <= 10000),
      pontos_menores text CHECK (char_length(pontos_menores) <= 10000),
      pontos_fortes text CHECK (char_length(pontos_fortes) <= 5000),
      recomendacao text CHECK (recomendacao IN ('aceitar', 'revisao_menor', 'revisao_maior', 'recusar')),
      situacao text NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'entregue', 'descartado')),
      entregue_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (situacao <> 'entregue'
        OR (recomendacao IS NOT NULL AND resumo_trabalho IS NOT NULL AND entregue_em IS NOT NULL))
    )
  `.execute(db)

  await sql`
    CREATE TABLE notas_editor (
      parecer_id uuid PRIMARY KEY REFERENCES pareceres (id) ON DELETE CASCADE,
      texto text NOT NULL CHECK (char_length(texto) <= 5000),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db)

  await sql`
    CREATE TABLE pontos (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      parecer_id uuid NOT NULL REFERENCES pareceres (id) ON DELETE CASCADE,
      manuscrito_id uuid NOT NULL REFERENCES manuscritos (id),
      versao_id uuid NOT NULL REFERENCES versoes (id),
      numero_revisor integer NOT NULL CHECK (numero_revisor >= 1),
      numero integer NOT NULL CHECK (numero >= 1),
      tipo text NOT NULL CHECK (tipo IN ('maior', 'menor', 'duvida', 'elogio')),
      secao text,
      trecho_inicio integer CHECK (trecho_inicio >= 0),
      trecho_fim integer,
      trecho_texto text CHECK (char_length(trecho_texto) <= 2000),
      texto text NOT NULL CHECK (char_length(texto) <= 5000),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (manuscrito_id, numero_revisor, numero),
      CHECK (trecho_fim IS NULL OR trecho_fim >= trecho_inicio)
    )
  `.execute(db)
  await sql`CREATE INDEX pontos_parecer_idx ON pontos (parecer_id)`.execute(db)

  await sql`
    CREATE TABLE atendimentos_ponto (
      ponto_id uuid NOT NULL REFERENCES pontos (id),
      parecer_id uuid NOT NULL REFERENCES pareceres (id),
      marca text NOT NULL CHECK (marca IN ('atendido', 'parcial', 'nao_atendido')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (ponto_id, parecer_id)
    )
  `.execute(db)

  await sql`
    CREATE TABLE cartas_resposta (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      rodada_id uuid NOT NULL UNIQUE REFERENCES rodadas (id),
      situacao text NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'enviada')),
      versao_nova_id uuid REFERENCES versoes (id),
      avisos_ignorados jsonb,
      enviada_em timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (situacao <> 'enviada' OR (versao_nova_id IS NOT NULL AND enviada_em IS NOT NULL))
    )
  `.execute(db)

  await sql`
    CREATE TABLE respostas_ponto (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      carta_id uuid NOT NULL REFERENCES cartas_resposta (id) ON DELETE CASCADE,
      ponto_id uuid NOT NULL REFERENCES pontos (id),
      acao text NOT NULL CHECK (acao IN ('alterei', 'discordo', 'esclareci')),
      texto text CHECK (char_length(texto) <= 5000),
      secao text,
      trecho_inicio integer,
      trecho_fim integer,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (carta_id, ponto_id),
      CHECK (acao <> 'discordo' OR texto IS NOT NULL),
      CHECK (acao <> 'alterei' OR (secao IS NOT NULL AND trecho_inicio IS NOT NULL AND trecho_fim IS NOT NULL))
    )
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS respostas_ponto`.execute(db)
  await sql`DROP TABLE IF EXISTS cartas_resposta`.execute(db)
  await sql`DROP TABLE IF EXISTS atendimentos_ponto`.execute(db)
  await sql`DROP TABLE IF EXISTS pontos`.execute(db)
  await sql`DROP TABLE IF EXISTS notas_editor`.execute(db)
  await sql`DROP TABLE IF EXISTS pareceres`.execute(db)
  await sql`DROP TABLE IF EXISTS convites_revisao`.execute(db)
  await sql`DROP TABLE IF EXISTS rodadas`.execute(db)
}
