// Regras que o banco garante: updated_at e updated_by automáticos, tabelas que só aceitam inserção,
// registros travados depois de entregues, conflito de papel e auditoria. Esquema do banco v1.0, seção 3.
import { type Kysely, sql } from 'kysely'

const COM_UPDATED_AT = [
  'usuarios', 'sessoes', 'contas', 'verificacoes', 'convites_entrada', 'revistas', 'roteiros_secao',
  'manuscritos', 'autores_manuscrito', 'rodadas', 'convites_revisao', 'pareceres', 'notas_editor',
  'pontos', 'atendimentos_ponto', 'cartas_resposta', 'respostas_ponto', 'publicacoes', 'retiradas',
  'pedidos_correcao_autoria', 'exportacoes_dados',
] as const

const COM_UPDATED_BY = [
  'usuarios', 'revistas', 'roteiros_secao', 'manuscritos', 'convites_revisao', 'publicacoes',
  'retiradas', 'pedidos_correcao_autoria',
] as const

// Tabelas com dado pessoal auditadas. A chave entra como argumento quando a tabela não tem coluna id.
const AUDITADAS: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
  ['usuarios', []], ['contas', []], ['convites_entrada', []],
  ['editores_revista', ['revista_id', 'usuario_id']],
  ['membros_revista', ['revista_id', 'usuario_id', 'papel']],
  ['manuscritos', []], ['autores_manuscrito', []],
  ['acesso', ['manuscrito_id', 'usuario_id', 'papel']],
  ['convites_revisao', []], ['publicacoes', []], ['versoes_publicadas', []], ['retiradas', []],
  ['manifestacoes_retirada', []], ['pedidos_correcao_autoria', []], ['exportacoes_dados', []],
]

export async function up(db: Kysely<any>): Promise<void> {
  // ---------- updated_at e updated_by ----------
  await sql`
    CREATE FUNCTION definir_updated_by() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      NEW.updated_by := coalesce(req_ator(), NEW.updated_by);
      RETURN NEW;
    END
    $$
  `.execute(db)
  for (const t of COM_UPDATED_AT) {
    await sql`
      CREATE TRIGGER a_updated_at BEFORE UPDATE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION definir_updated_at()
    `.execute(db)
  }
  for (const t of COM_UPDATED_BY) {
    await sql`
      CREATE TRIGGER a_updated_by BEFORE INSERT OR UPDATE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION definir_updated_by()
    `.execute(db)
  }

  // ---------- funções de apoio ----------
  await sql`
    CREATE FUNCTION manuscrito_publicado(p_manuscrito uuid) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$ SELECT EXISTS (SELECT 1 FROM publicacoes WHERE manuscrito_id = p_manuscrito) $$
  `.execute(db)

  // Só a função de expurgo (que roda como req_expurgo) apaga, e só manuscrito sem publicação.
  await sql`
    CREATE FUNCTION exigir_expurgo(p_manuscrito uuid, p_tabela text) RETURNS void
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF current_user <> 'req_expurgo' THEN
        RAISE EXCEPTION 'linhas de % só saem pela função de expurgo', p_tabela USING ERRCODE = 'insufficient_privilege';
      END IF;
      IF p_manuscrito IS NOT NULL AND manuscrito_publicado(p_manuscrito) THEN
        RAISE EXCEPTION 'manuscrito publicado não pode ser expurgado (%)', p_tabela USING ERRCODE = 'check_violation';
      END IF;
    END
    $$
  `.execute(db)

  // ---------- só inserção ----------
  await sql`
    CREATE FUNCTION travar_imutavel() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      RAISE EXCEPTION '% só aceita inserção', TG_TABLE_NAME USING ERRCODE = 'check_violation';
    END
    $$
  `.execute(db)
  for (const t of ['registros', 'versoes_publicadas']) {
    await sql`
      CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION travar_imutavel()
    `.execute(db)
    await sql`
      CREATE TRIGGER b_travar_truncate BEFORE TRUNCATE ON ${sql.table(t)}
      FOR EACH STATEMENT EXECUTE FUNCTION travar_imutavel()
    `.execute(db)
  }

  await sql`
    CREATE FUNCTION travar_versoes_eventos() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION '% não muda', TG_TABLE_NAME USING ERRCODE = 'check_violation';
      END IF;
      -- IFs separados: o PL/pgSQL resolve OLD.publicacao_id mesmo quando a primeira condição é falsa.
      IF TG_TABLE_NAME = 'eventos' THEN
        IF OLD.publicacao_id IS NOT NULL THEN
          RAISE EXCEPTION 'eventos de publicação nunca saem' USING ERRCODE = 'check_violation';
        END IF;
      END IF;
      PERFORM exigir_expurgo(OLD.manuscrito_id, TG_TABLE_NAME);
      RETURN OLD;
    END
    $$
  `.execute(db)
  for (const t of ['versoes', 'eventos']) {
    await sql`
      CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION travar_versoes_eventos()
    `.execute(db)
  }

  await sql`
    CREATE FUNCTION travar_textos_publicados() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'textos_publicados não muda' USING ERRCODE = 'check_violation';
      END IF;
      IF current_user <> 'req_expurgo' OR NOT EXISTS (
        SELECT 1 FROM versoes_publicadas vp JOIN publicacoes p ON p.id = vp.publicacao_id
        WHERE vp.id = OLD.versao_publicada_id AND p.situacao = 'retirada'
      ) THEN
        RAISE EXCEPTION 'texto publicado só sai pela retirada aceita' USING ERRCODE = 'insufficient_privilege';
      END IF;
      RETURN OLD;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON textos_publicados
    FOR EACH ROW EXECUTE FUNCTION travar_textos_publicados()
  `.execute(db)

  await sql`
    CREATE FUNCTION travar_publicacoes() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'publicação nunca é apagada' USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.registro_id IS DISTINCT FROM OLD.registro_id
         OR NEW.manuscrito_id IS DISTINCT FROM OLD.manuscrito_id
         OR NEW.revista_id IS DISTINCT FROM OLD.revista_id
         OR NEW.publicada_em IS DISTINCT FROM OLD.publicada_em
         OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'na publicação só mudam situação, DOI, versão atual, retratação e retirada'
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON publicacoes
    FOR EACH ROW EXECUTE FUNCTION travar_publicacoes()
  `.execute(db)

  // ---------- travados depois de entregue, enviada ou decidida ----------
  await sql`
    CREATE FUNCTION manuscrito_do_parecer(p_parecer uuid) RETURNS uuid
    LANGUAGE sql STABLE
    AS $$
      SELECT r.manuscrito_id FROM pareceres pa
      JOIN convites_revisao cr ON cr.id = pa.convite_id
      JOIN rodadas r ON r.id = cr.rodada_id
      WHERE pa.id = p_parecer
    $$
  `.execute(db)

  await sql`
    CREATE FUNCTION travar_pareceres() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF OLD.situacao = 'entregue' THEN
        IF TG_OP = 'UPDATE' THEN
          RAISE EXCEPTION 'parecer entregue não muda' USING ERRCODE = 'check_violation';
        END IF;
        PERFORM exigir_expurgo(manuscrito_do_parecer(OLD.id), 'pareceres');
      END IF;
      RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON pareceres
    FOR EACH ROW EXECUTE FUNCTION travar_pareceres()
  `.execute(db)

  // pontos e notas_editor seguem o parecer: nada entra, muda ou sai depois da entrega.
  await sql`
    CREATE FUNCTION travar_filhos_parecer() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_parecer uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.parecer_id ELSE NEW.parecer_id END;
    BEGIN
      IF EXISTS (SELECT 1 FROM pareceres WHERE id = v_parecer AND situacao = 'entregue') THEN
        IF TG_OP <> 'DELETE' THEN
          RAISE EXCEPTION '% de parecer entregue não muda', TG_TABLE_NAME USING ERRCODE = 'check_violation';
        END IF;
        PERFORM exigir_expurgo(manuscrito_do_parecer(v_parecer), TG_TABLE_NAME);
      END IF;
      RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END
    $$
  `.execute(db)
  for (const t of ['pontos', 'notas_editor']) {
    await sql`
      CREATE TRIGGER b_travar BEFORE INSERT OR UPDATE OR DELETE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION travar_filhos_parecer()
    `.execute(db)
  }

  await sql`
    CREATE FUNCTION travar_rodadas() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF OLD.decisao IS NOT NULL THEN
        IF TG_OP = 'UPDATE' THEN
          RAISE EXCEPTION 'rodada decidida não muda' USING ERRCODE = 'check_violation';
        END IF;
        PERFORM exigir_expurgo(OLD.manuscrito_id, 'rodadas');
      END IF;
      RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON rodadas
    FOR EACH ROW EXECUTE FUNCTION travar_rodadas()
  `.execute(db)

  await sql`
    CREATE FUNCTION travar_cartas() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF OLD.situacao = 'enviada' THEN
        IF TG_OP = 'UPDATE' THEN
          RAISE EXCEPTION 'carta enviada não muda' USING ERRCODE = 'check_violation';
        END IF;
        PERFORM exigir_expurgo((SELECT manuscrito_id FROM rodadas WHERE id = OLD.rodada_id), 'cartas_resposta');
      END IF;
      RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_travar BEFORE UPDATE OR DELETE ON cartas_resposta
    FOR EACH ROW EXECUTE FUNCTION travar_cartas()
  `.execute(db)

  await sql`
    CREATE FUNCTION travar_respostas() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_carta uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.carta_id ELSE NEW.carta_id END;
    BEGIN
      IF EXISTS (SELECT 1 FROM cartas_resposta WHERE id = v_carta AND situacao = 'enviada') THEN
        IF TG_OP <> 'DELETE' THEN
          RAISE EXCEPTION 'resposta de carta enviada não muda' USING ERRCODE = 'check_violation';
        END IF;
        PERFORM exigir_expurgo((SELECT r.manuscrito_id FROM cartas_resposta c JOIN rodadas r ON r.id = c.rodada_id
                                WHERE c.id = v_carta), 'respostas_ponto');
      END IF;
      RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_travar BEFORE INSERT OR UPDATE OR DELETE ON respostas_ponto
    FOR EACH ROW EXECUTE FUNCTION travar_respostas()
  `.execute(db)

  // ---------- conflito de papel ----------
  await sql`
    CREATE FUNCTION conferir_conflito_papel() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.revogado_em IS NULL AND EXISTS (
        SELECT 1 FROM acesso a
        WHERE a.manuscrito_id = NEW.manuscrito_id AND a.usuario_id = NEW.usuario_id
          AND a.revogado_em IS NULL AND a.papel <> NEW.papel
          AND (a.papel = 'autor' OR NEW.papel = 'autor')
      ) THEN
        RAISE EXCEPTION 'autor não pode ser editor nem revisor do mesmo manuscrito' USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END
    $$
  `.execute(db)
  await sql`
    CREATE TRIGGER b_conflito BEFORE INSERT OR UPDATE ON acesso
    FOR EACH ROW EXECUTE FUNCTION conferir_conflito_papel()
  `.execute(db)

  // ---------- auditoria (só nomes de colunas, nunca valores) ----------
  await sql`
    CREATE FUNCTION auditar() RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
      v_linha jsonb := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END);
      v_chave text;
      v_colunas text[];
      i integer;
    BEGIN
      IF TG_NARGS = 0 THEN
        v_chave := v_linha ->> 'id';
      ELSE
        v_chave := '';
        FOR i IN 0 .. TG_NARGS - 1 LOOP
          v_chave := v_chave || CASE WHEN i > 0 THEN ':' ELSE '' END || (v_linha ->> TG_ARGV[i]);
        END LOOP;
      END IF;
      IF TG_OP = 'UPDATE' THEN
        SELECT array_agg(n.key ORDER BY n.key) INTO v_colunas
        FROM jsonb_each(to_jsonb(NEW)) n
        JOIN jsonb_each(to_jsonb(OLD)) o ON o.key = n.key
        WHERE n.value IS DISTINCT FROM o.value AND n.key NOT IN ('updated_at', 'updated_by');
        IF v_colunas IS NULL THEN
          RETURN NULL;
        END IF;
      END IF;
      INSERT INTO auditoria (tabela, registro_id, acao, ator_id, colunas)
      VALUES (TG_TABLE_NAME, v_chave, lower(TG_OP), req_ator(), v_colunas);
      RETURN NULL;
    END
    $$
  `.execute(db)
  for (const [t, chave] of AUDITADAS) {
    const args = chave.length ? sql.raw(chave.map((c) => `'${c}'`).join(', ')) : sql.raw('')
    await sql`
      CREATE TRIGGER z_auditar AFTER INSERT OR UPDATE OR DELETE ON ${sql.table(t)}
      FOR EACH ROW EXECUTE FUNCTION auditar(${args})
    `.execute(db)
  }
}

export async function down(db: Kysely<any>): Promise<void> {
  for (const [t] of AUDITADAS) {
    await sql`DROP TRIGGER IF EXISTS z_auditar ON ${sql.table(t)}`.execute(db)
  }
  await sql`DROP TRIGGER IF EXISTS b_conflito ON acesso`.execute(db)
  for (const t of ['registros', 'versoes_publicadas', 'versoes', 'eventos', 'textos_publicados', 'publicacoes',
    'pareceres', 'pontos', 'notas_editor', 'rodadas', 'cartas_resposta', 'respostas_ponto']) {
    await sql`DROP TRIGGER IF EXISTS b_travar ON ${sql.table(t)}`.execute(db)
  }
  for (const t of ['registros', 'versoes_publicadas']) {
    await sql`DROP TRIGGER IF EXISTS b_travar_truncate ON ${sql.table(t)}`.execute(db)
  }
  for (const t of COM_UPDATED_BY) {
    await sql`DROP TRIGGER IF EXISTS a_updated_by ON ${sql.table(t)}`.execute(db)
  }
  for (const t of COM_UPDATED_AT) {
    await sql`DROP TRIGGER IF EXISTS a_updated_at ON ${sql.table(t)}`.execute(db)
  }
  for (const f of ['auditar()', 'conferir_conflito_papel()', 'travar_respostas()', 'travar_cartas()',
    'travar_rodadas()', 'travar_filhos_parecer()', 'travar_pareceres()', 'manuscrito_do_parecer(uuid)',
    'travar_publicacoes()', 'travar_textos_publicados()', 'travar_versoes_eventos()', 'travar_imutavel()',
    'exigir_expurgo(uuid, text)', 'manuscrito_publicado(uuid)', 'definir_updated_by()']) {
    await sql`DROP FUNCTION IF EXISTS ${sql.raw(f)}`.execute(db)
  }
}
