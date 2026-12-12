// Funções de publicação, expurgo e retirada. Esquema do banco v1.0, seções 3 e 5.
// As de expurgo e retirada pertencem a req_expurgo (SECURITY DEFINER): só elas passam pelos gatilhos de exclusão.
import { type Kysely, sql } from 'kysely'

const DO_EXPURGO = [
  'expurgar_manuscrito(uuid)', 'excluir_conta(uuid)', 'aplicar_retirada(uuid)',
  'expurgar_vencidos()', 'refazer_expurgos()',
] as const

export async function up(db: Kysely<any>): Promise<void> {
  // Registro sem buraco: chamada dentro da transação de publicar; trava a linha do ano (FL-009).
  await sql`
    CREATE FUNCTION proximo_registro(p_ano integer) RETURNS registros
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_numero integer;
      v_registro registros;
    BEGIN
      INSERT INTO contador_registro (ano, ultimo) VALUES (p_ano, 0) ON CONFLICT (ano) DO NOTHING;
      SELECT ultimo + 1 INTO v_numero FROM contador_registro WHERE ano = p_ano FOR UPDATE;
      UPDATE contador_registro SET ultimo = v_numero WHERE ano = p_ano;
      INSERT INTO registros (ano, numero) VALUES (p_ano, v_numero) RETURNING * INTO v_registro;
      RETURN v_registro;
    END
    $$
  `.execute(db)

  await sql`
    CREATE FUNCTION registrar_expurgo(p_tipo text, p_alvo uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
    BEGIN
      -- Ao refazer expurgos depois de restaurar uma cópia, a lista já tem a linha.
      IF coalesce(current_setting('req.refazendo', true), '') <> '1' THEN
        INSERT INTO expurgos (tipo, alvo_id) VALUES (p_tipo, p_alvo);
      END IF;
    END
    $$
  `.execute(db)

  await sql`
    CREATE FUNCTION expurgar_manuscrito(p_manuscrito uuid) RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    BEGIN
      IF manuscrito_publicado(p_manuscrito) THEN
        RAISE EXCEPTION 'manuscrito publicado não pode ser expurgado' USING ERRCODE = 'check_violation';
      END IF;
      DELETE FROM respostas_ponto WHERE carta_id IN (
        SELECT c.id FROM cartas_resposta c JOIN rodadas r ON r.id = c.rodada_id WHERE r.manuscrito_id = p_manuscrito);
      DELETE FROM cartas_resposta WHERE rodada_id IN (SELECT id FROM rodadas WHERE manuscrito_id = p_manuscrito);
      DELETE FROM atendimentos_ponto WHERE ponto_id IN (SELECT id FROM pontos WHERE manuscrito_id = p_manuscrito);
      DELETE FROM pontos WHERE manuscrito_id = p_manuscrito;
      DELETE FROM notas_editor WHERE parecer_id IN (
        SELECT pa.id FROM pareceres pa JOIN convites_revisao cr ON cr.id = pa.convite_id
        JOIN rodadas r ON r.id = cr.rodada_id WHERE r.manuscrito_id = p_manuscrito);
      DELETE FROM pareceres WHERE convite_id IN (
        SELECT cr.id FROM convites_revisao cr JOIN rodadas r ON r.id = cr.rodada_id WHERE r.manuscrito_id = p_manuscrito);
      DELETE FROM convites_revisao WHERE rodada_id IN (SELECT id FROM rodadas WHERE manuscrito_id = p_manuscrito);
      DELETE FROM rodadas WHERE manuscrito_id = p_manuscrito;
      DELETE FROM avisos WHERE manuscrito_id = p_manuscrito;
      DELETE FROM eventos WHERE manuscrito_id = p_manuscrito;
      DELETE FROM acesso WHERE manuscrito_id = p_manuscrito;
      DELETE FROM autores_manuscrito WHERE manuscrito_id = p_manuscrito;
      DELETE FROM versoes WHERE manuscrito_id = p_manuscrito;
      DELETE FROM manuscritos WHERE id = p_manuscrito;
      PERFORM registrar_expurgo('manuscrito', p_manuscrito);
    END
    $$
  `.execute(db)

  // RF-032. Decisão 5 (aprovada): coautoria em manuscrito de outra pessoa fica, sem a conta ligada.
  await sql`
    CREATE FUNCTION excluir_conta(p_usuario uuid) RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
      v_email text;
      v_m record;
    BEGIN
      SELECT email::text INTO v_email FROM usuarios WHERE id = p_usuario AND papel <> 'removido' FOR UPDATE;
      IF NOT FOUND THEN
        RETURN;
      END IF;

      DELETE FROM sessoes WHERE usuario_id = p_usuario;
      DELETE FROM contas WHERE usuario_id = p_usuario;
      DELETE FROM verificacoes WHERE identificador = v_email;
      DELETE FROM avisos WHERE usuario_id = p_usuario;
      DELETE FROM exportacoes_dados WHERE usuario_id = p_usuario;
      DELETE FROM editores_revista WHERE usuario_id = p_usuario;
      DELETE FROM membros_revista WHERE usuario_id = p_usuario;

      -- Pareceres em rascunho saem; convites em aberto são cancelados.
      DELETE FROM pontos WHERE parecer_id IN (
        SELECT pa.id FROM pareceres pa JOIN convites_revisao cr ON cr.id = pa.convite_id
        WHERE cr.revisor_id = p_usuario AND pa.situacao <> 'entregue');
      DELETE FROM notas_editor WHERE parecer_id IN (
        SELECT pa.id FROM pareceres pa JOIN convites_revisao cr ON cr.id = pa.convite_id
        WHERE cr.revisor_id = p_usuario AND pa.situacao <> 'entregue');
      DELETE FROM pareceres WHERE situacao <> 'entregue'
        AND convite_id IN (SELECT id FROM convites_revisao WHERE revisor_id = p_usuario);
      UPDATE convites_revisao SET situacao = 'cancelado', motivo_cancelamento = 'Conta do revisor excluída'
        WHERE revisor_id = p_usuario AND situacao IN ('pendente', 'aceito')
          AND NOT EXISTS (SELECT 1 FROM pareceres pa WHERE pa.convite_id = convites_revisao.id);

      -- Manuscritos não publicados que ele criou: expurgo, com aviso aos editores dos que já estavam em avaliação.
      FOR v_m IN SELECT id, revista_id, etapa FROM manuscritos
                 WHERE criado_por = p_usuario AND NOT manuscrito_publicado(id) LOOP
        IF v_m.etapa <> 'rascunho' THEN
          INSERT INTO avisos (usuario_id, tipo, texto)
          SELECT e.usuario_id, 'manuscrito_expurgado',
                 'Um manuscrito em avaliação foi apagado porque o autor excluiu a conta.'
          FROM editores_revista e WHERE e.revista_id = v_m.revista_id AND e.usuario_id <> p_usuario;
        END IF;
        PERFORM expurgar_manuscrito(v_m.id);
      END LOOP;

      UPDATE autores_manuscrito SET usuario_id = NULL, correspondente = false WHERE usuario_id = p_usuario;

      UPDATE usuarios
        SET nome = NULL, email = NULL, afiliacao = NULL, orcid = NULL, email_verificado = false,
            papel = 'removido', deleted_at = now()
        WHERE id = p_usuario;

      PERFORM registrar_expurgo('conta', p_usuario);
    END
    $$
  `.execute(db)

  // RF-033. Decisão 4 (aprovada): a retirada aceita apaga o texto publicado.
  await sql`
    CREATE FUNCTION aplicar_retirada(p_retirada uuid) RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
      v_r retiradas;
    BEGIN
      SELECT * INTO v_r FROM retiradas WHERE id = p_retirada;
      IF NOT FOUND OR v_r.situacao <> 'aceito' THEN
        RAISE EXCEPTION 'só a retirada aceita apaga o texto' USING ERRCODE = 'check_violation';
      END IF;
      UPDATE publicacoes
        SET situacao = 'retirada', retirada_em = coalesce(retirada_em, now()),
            motivo_retirada = coalesce(motivo_retirada, v_r.motivo_decisao, v_r.motivo)
        WHERE id = v_r.publicacao_id;
      DELETE FROM textos_publicados WHERE versao_publicada_id IN (
        SELECT id FROM versoes_publicadas WHERE publicacao_id = v_r.publicacao_id);
      PERFORM registrar_expurgo('retirada', v_r.publicacao_id);
    END
    $$
  `.execute(db)

  // Rotina da noite. Prazos da decisão 2 (aprovada).
  await sql`
    CREATE FUNCTION expurgar_vencidos() RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
      v jsonb := '{}'::jsonb;
      n integer;
      v_m record;
    BEGIN
      DELETE FROM sessoes WHERE expira_em < now();
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('sessoes', n);

      DELETE FROM verificacoes WHERE expira_em < now() - interval '1 day';
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('verificacoes', n);

      DELETE FROM convites_entrada WHERE coalesce(usado_em, expira_em) < now() - interval '30 days';
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('convites_entrada', n);

      DELETE FROM avisos WHERE (lido_em IS NOT NULL AND lido_em < now() - interval '180 days')
                            OR (lido_em IS NULL AND created_at < now() - interval '1 year');
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('avisos', n);

      -- A API apaga o arquivo; aqui sai a linha.
      DELETE FROM exportacoes_dados WHERE (situacao = 'pronta' AND pronta_em < now() - interval '7 days')
                                       OR (situacao = 'falhou' AND pedida_em < now() - interval '7 days');
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('exportacoes_dados', n);

      n := 0;
      FOR v_m IN SELECT id FROM manuscritos m
                 WHERE NOT manuscrito_publicado(m.id) AND (
                       m.deleted_at IS NOT NULL
                    OR (m.etapa = 'recusado' AND m.etapa_desde < now() - interval '2 years')
                    OR (m.etapa = 'rascunho' AND m.updated_at < now() - interval '1 year')) LOOP
        PERFORM expurgar_manuscrito(v_m.id);
        n := n + 1;
      END LOOP;
      v := v || jsonb_build_object('manuscritos', n);

      DELETE FROM auditoria WHERE created_at < now() - interval '2 years';
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('auditoria', n);

      DELETE FROM expurgos WHERE executado_em < now() - interval '60 days';
      GET DIAGNOSTICS n = ROW_COUNT; v := v || jsonb_build_object('expurgos', n);

      RETURN v;
    END
    $$
  `.execute(db)

  // Depois de restaurar uma cópia: refaz cada expurgo da lista antes de abrir o app.
  await sql`
    CREATE FUNCTION refazer_expurgos() RETURNS integer
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
      v_e record;
      n integer := 0;
    BEGIN
      PERFORM set_config('req.refazendo', '1', true);
      FOR v_e IN SELECT tipo, alvo_id FROM expurgos ORDER BY executado_em LOOP
        IF v_e.tipo = 'conta' AND EXISTS (SELECT 1 FROM usuarios WHERE id = v_e.alvo_id AND papel <> 'removido') THEN
          PERFORM excluir_conta(v_e.alvo_id); n := n + 1;
        ELSIF v_e.tipo = 'manuscrito' AND EXISTS (SELECT 1 FROM manuscritos WHERE id = v_e.alvo_id) THEN
          PERFORM expurgar_manuscrito(v_e.alvo_id); n := n + 1;
        ELSIF v_e.tipo = 'retirada' THEN
          UPDATE publicacoes SET situacao = 'retirada', retirada_em = coalesce(retirada_em, now()),
                 motivo_retirada = coalesce(motivo_retirada, 'Retirada aceita')
           WHERE id = v_e.alvo_id AND situacao <> 'retirada';
          DELETE FROM textos_publicados WHERE versao_publicada_id IN (
            SELECT id FROM versoes_publicadas WHERE publicacao_id = v_e.alvo_id);
          n := n + 1;
        END IF;
      END LOOP;
      PERFORM set_config('req.refazendo', '', true);
      RETURN n;
    END
    $$
  `.execute(db)

  // Para virar dono de função, req_expurgo precisa de CREATE no esquema só durante a troca.
  await sql`GRANT CREATE ON SCHEMA public TO req_expurgo`.execute(db)
  for (const f of DO_EXPURGO) {
    await sql`ALTER FUNCTION ${sql.raw(f)} OWNER TO req_expurgo`.execute(db)
  }
  await sql`REVOKE CREATE ON SCHEMA public FROM req_expurgo`.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  for (const f of [...DO_EXPURGO].reverse()) {
    await sql`DROP FUNCTION IF EXISTS ${sql.raw(f)}`.execute(db)
  }
  await sql`DROP FUNCTION IF EXISTS registrar_expurgo(text, uuid)`.execute(db)
  await sql`DROP FUNCTION IF EXISTS proximo_registro(integer)`.execute(db)
}
