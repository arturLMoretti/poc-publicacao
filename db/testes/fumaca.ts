// Teste de fumaça do banco: confere as regras da seção 3 e os expurgos da seção 5 do esquema.
// Usa só dados sintéticos. Precisa de um banco recém-migrado:
//   API_URL  -> conexão como req_api
//   DONO_URL -> conexão como req_dono (para provar que nem o dono passa pelos gatilhos)
import pg from 'pg'

const api = new pg.Client({ connectionString: process.env.API_URL })
const dono = new pg.Client({ connectionString: process.env.DONO_URL })
let falhas = 0

async function ok(desc: string, fn: () => Promise<unknown>) {
  try {
    await fn()
    console.log(`ok     ${desc}`)
  } catch (e) {
    falhas++
    console.log(`FALHOU ${desc}: ${(e as Error).message}`)
  }
}

async function recusa(desc: string, fn: () => Promise<unknown>) {
  try {
    await api.query('SAVEPOINT s')
    await fn()
    falhas++
    console.log(`FALHOU ${desc}: o banco aceitou`)
  } catch (e) {
    console.log(`ok     ${desc} (recusado: ${(e as Error).message})`)
  } finally {
    await api.query('ROLLBACK TO SAVEPOINT s').catch(() => {})
  }
}

function igual(a: unknown, b: unknown, desc: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${desc}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`)
}

const q = async (sql: string, p: unknown[] = []) => (await api.query(sql, p)).rows
const um = async (sql: string, p: unknown[] = []) => (await q(sql, p))[0]
const hash = (c: string) => c.repeat(64).slice(0, 64)

async function usuario(nome: string, email: string, papel = 'membro') {
  return (await um('INSERT INTO usuarios (nome, email, papel) VALUES ($1, $2, $3) RETURNING id', [nome, email, papel])).id as string
}

async function manuscrito(revista: string, autor: string, titulo: string) {
  const m = (await um(
    `INSERT INTO manuscritos (revista_id, criado_por, titulo, licenca, etapa) VALUES ($1, $2, $3, 'CC-BY-4.0', 'submetido') RETURNING id`,
    [revista, autor, titulo])).id as string
  await q(`INSERT INTO autores_manuscrito (manuscrito_id, ordem, usuario_id, nome, correspondente) VALUES ($1, 1, $2, 'Autora Sintética', true)`, [m, autor])
  await q(`INSERT INTO versoes (manuscrito_id, numero, secoes, titulo, licenca, autores, hash_sha256, enviada_por)
           VALUES ($1, 1, '[]', $2, 'CC-BY-4.0', '[]', $3, $4)`, [m, titulo, hash('a'), autor])
  await q(`INSERT INTO acesso (manuscrito_id, usuario_id, papel, concedido_por) VALUES ($1, $2, 'autor', $2)`, [m, autor])
  return m
}

async function publicar(m: string, revista: string, editor: string) {
  await api.query('BEGIN')
  const reg = await um('SELECT * FROM proximo_registro(2026)')
  const pub = (await um(`INSERT INTO publicacoes (registro_id, manuscrito_id, revista_id) VALUES ($1, $2, $3) RETURNING id`,
    [reg.id, m, revista])).id as string
  const vp = (await um(`INSERT INTO versoes_publicadas (publicacao_id, numero, titulo, licenca, autores, revista_nome, publicada_por)
                        VALUES ($1, 1, 'Título', 'CC-BY-4.0', '[]', 'Revista Teste', $2) RETURNING id`, [pub, editor])).id as string
  await q(`INSERT INTO textos_publicados (versao_publicada_id, secoes) VALUES ($1, '[{"chave":"intro","titulo":"Introdução","texto":"..."}]')`, [vp])
  await q(`INSERT INTO eventos (publicacao_id, manuscrito_id, tipo, papel_ator, ator_id, visivel_para)
           VALUES ($1, $2, 'publicado', 'editor', $3, '{autor,editor}')`, [pub, m, editor])
  await q(`UPDATE manuscritos SET etapa = 'publicado' WHERE id = $1`, [m])
  await api.query('COMMIT')
  return { codigo: reg.codigo as string, pub, vp }
}

await api.connect()
await dono.connect()

const admin = await usuario('Admin Sintético', 'admin@exemplo.test', 'admin')
await api.query(`SET req.ator = '${admin}'`)
const autora = await usuario('Autora Sintética', 'autora@exemplo.test')
const coautor = await usuario('Coautor Sintético', 'coautor@exemplo.test')
const outra = await usuario('Outra Autora', 'outra@exemplo.test')
const editor = await usuario('Editor Sintético', 'editor@exemplo.test')
const revisor = await usuario('Revisor Sintético', 'revisor@exemplo.test')
const revista = (await um(`INSERT INTO revistas (sigla, nome) VALUES ('TST', 'Revista Teste') RETURNING id`)).id as string
await q(`INSERT INTO editores_revista (revista_id, usuario_id, adicionado_por) VALUES ($1, $2, $3)`, [revista, editor, admin])

await api.query('BEGIN')

await recusa('sessão com IP é recusada (decisão 3)', () =>
  q(`INSERT INTO sessoes (usuario_id, token, expira_em, ip) VALUES ($1, 't1', now() + interval '7 days', '10.0.0.1')`, [autora]))
await ok('sessão sem IP e sem navegador é aceita', () =>
  q(`INSERT INTO sessoes (usuario_id, token, expira_em) VALUES ($1, 't2', now() + interval '7 days')`, [autora]))
await recusa('ORCID fora do formato é recusado', () =>
  q(`UPDATE usuarios SET orcid = '1234' WHERE id = $1`, [autora]))

const m1 = await manuscrito(revista, autora, 'Manuscrito publicado')
await q(`INSERT INTO acesso (manuscrito_id, usuario_id, papel, concedido_por) VALUES ($1, $2, 'editor', $2)`, [m1, editor])
await recusa('autora não pode ser revisora do próprio manuscrito', () =>
  q(`INSERT INTO acesso (manuscrito_id, usuario_id, papel, numero_revisor, concedido_por) VALUES ($1, $2, 'revisor', 2, $3)`, [m1, autora, editor]))
await recusa('dois autores correspondentes são recusados', () =>
  q(`INSERT INTO autores_manuscrito (manuscrito_id, ordem, usuario_id, nome, correspondente) VALUES ($1, 2, $2, 'Coautor', true)`, [m1, coautor]))
await recusa('correspondente sem conta é recusado', () =>
  q(`INSERT INTO autores_manuscrito (manuscrito_id, ordem, nome, correspondente) VALUES ($1, 3, 'Sem conta', true)`, [m1]))
await recusa('versão 2 sem resumo das mudanças é recusada', () =>
  q(`INSERT INTO versoes (manuscrito_id, numero, secoes, titulo, licenca, autores, hash_sha256, enviada_por)
     VALUES ($1, 2, '[]', 'x', 'CC-BY-4.0', '[]', $2, $3)`, [m1, hash('b'), autora]))

// Revisão
const v1 = (await um('SELECT id FROM versoes WHERE manuscrito_id = $1', [m1])).id
const rod = (await um(`INSERT INTO rodadas (manuscrito_id, numero, versao_id) VALUES ($1, 1, $2) RETURNING id`, [m1, v1])).id
await q(`INSERT INTO acesso (manuscrito_id, usuario_id, papel, numero_revisor, concedido_por) VALUES ($1, $2, 'revisor', 1, $3)`, [m1, revisor, editor])
const conv = (await um(`INSERT INTO convites_revisao (rodada_id, revisor_id, convidado_por, situacao) VALUES ($1, $2, $3, 'aceito') RETURNING id`, [rod, revisor, editor])).id
const par = (await um(`INSERT INTO pareceres (convite_id, resumo_trabalho, recomendacao) VALUES ($1, 'Resumo', 'revisao_menor') RETURNING id`, [conv])).id
await q(`INSERT INTO pontos (parecer_id, manuscrito_id, versao_id, numero_revisor, numero, tipo, texto) VALUES ($1, $2, $3, 1, 1, 'menor', 'Ponto R1.1')`, [par, m1, v1])
await q(`INSERT INTO notas_editor (parecer_id, texto) VALUES ($1, 'Só para o editor')`, [par])
await ok('parecer é entregue', () => q(`UPDATE pareceres SET situacao = 'entregue', entregue_em = now() WHERE id = $1`, [par]))
await recusa('parecer entregue não muda', () => q(`UPDATE pareceres SET recomendacao = 'aceitar' WHERE id = $1`, [par]))
await recusa('ponto novo em parecer entregue é recusado', () =>
  q(`INSERT INTO pontos (parecer_id, manuscrito_id, versao_id, numero_revisor, numero, tipo, texto) VALUES ($1, $2, $3, 1, 2, 'menor', 'R1.2')`, [par, m1, v1]))
await recusa('nota ao editor de parecer entregue não muda', () => q(`UPDATE notas_editor SET texto = 'x' WHERE parecer_id = $1`, [par]))
await recusa('a API não apaga parecer entregue', () => q(`DELETE FROM pareceres WHERE id = $1`, [par]))
await ok('editor decide a rodada', () =>
  q(`UPDATE rodadas SET decisao = 'aceitar', decidida_por = $2, decidida_em = now() WHERE id = $1`, [rod, editor]))
await recusa('rodada decidida não muda', () => q(`UPDATE rodadas SET mensagem_decisao = 'x' WHERE id = $1`, [rod]))
await api.query('COMMIT')

// Publicação e registro
let p1!: Awaited<ReturnType<typeof publicar>>
await ok('primeira publicação recebe REQ/2026.00001', async () => {
  p1 = await publicar(m1, revista, editor)
  igual(p1.codigo, 'REQ/2026.00001', 'código')
})
await ok('publicação que falha não gasta número', async () => {
  await api.query('BEGIN')
  await um('SELECT * FROM proximo_registro(2026)')
  await api.query('ROLLBACK')
  const m2 = await manuscrito(revista, outra, 'Segundo publicado')
  const p2 = await publicar(m2, revista, editor)
  igual(p2.codigo, 'REQ/2026.00002', 'código')
})

await api.query('BEGIN')
await recusa('registro não muda', () => q(`UPDATE registros SET numero = 9 WHERE codigo = 'REQ/2026.00001'`))
await recusa('registro não é apagado', () => q(`DELETE FROM registros WHERE codigo = 'REQ/2026.00001'`))
await recusa('versão publicada não muda', () => q(`UPDATE versoes_publicadas SET titulo = 'x' WHERE id = $1`, [p1.vp]))
await recusa('versão do manuscrito não muda', () => q(`UPDATE versoes SET titulo = 'x' WHERE manuscrito_id = $1`, [m1]))
await recusa('evento não muda', () => q(`UPDATE eventos SET motivo = 'x' WHERE manuscrito_id = $1`, [m1]))
await recusa('a API não apaga evento', () => q(`DELETE FROM eventos WHERE manuscrito_id = $1`, [m1]))
await recusa('publicação não é apagada', () => q(`DELETE FROM publicacoes WHERE id = $1`, [p1.pub]))
await recusa('publicação não troca de registro', () =>
  q(`UPDATE publicacoes SET registro_id = (SELECT id FROM registros WHERE codigo = 'REQ/2026.00002') WHERE id = $1`, [p1.pub]))
await ok('publicação aceita DOI', () => q(`UPDATE publicacoes SET doi = '10.99999/teste.1', doi_registrado_em = now() WHERE id = $1`, [p1.pub]))
await recusa('a API não apaga texto publicado', () => q(`DELETE FROM textos_publicados WHERE versao_publicada_id = $1`, [p1.vp]))
await recusa('revista em uso não pode ser apagada', () => q(`DELETE FROM revistas WHERE id = $1`, [revista]))
await recusa('expurgo de manuscrito publicado é recusado', () => q(`SELECT expurgar_manuscrito($1)`, [m1]))
await api.query('COMMIT')

await ok('o próprio dono do banco não muda registro', async () => {
  try {
    await dono.query(`UPDATE registros SET numero = 9 WHERE codigo = 'REQ/2026.00001'`)
  } catch {
    return
  }
  throw new Error('o banco aceitou')
})

// Retirada (decisão 4)
const ret = (await um(`INSERT INTO retiradas (publicacao_id, pedido_por, motivo, avisou_coautores_nao_membros)
                       VALUES ($1, $2, 'Erro nos dados', true) RETURNING id`, [p1.pub, autora])).id
await api.query('BEGIN')
await recusa('segundo pedido de retirada em andamento é recusado', () =>
  q(`INSERT INTO retiradas (publicacao_id, pedido_por, motivo, avisou_coautores_nao_membros) VALUES ($1, $2, 'De novo', true)`, [p1.pub, autora]))
await recusa('retirada ainda não aceita não apaga o texto', () => q(`SELECT aplicar_retirada($1)`, [ret]))
await api.query('COMMIT')
await ok('retirada aceita apaga o texto e mantém registro e metadados', async () => {
  await q(`UPDATE retiradas SET situacao = 'aceito', decidido_por = $2, decidido_em = now(), motivo_decisao = 'Retirada a pedido da autora' WHERE id = $1`, [ret, editor])
  await q(`SELECT aplicar_retirada($1)`, [ret])
  const t = await q(`SELECT 1 FROM textos_publicados WHERE versao_publicada_id = $1`, [p1.vp])
  igual(t.length, 0, 'textos restantes')
  const p = await um(`SELECT situacao FROM publicacoes WHERE id = $1`, [p1.pub])
  igual(p.situacao, 'retirada', 'situação')
  const vp = await q(`SELECT 1 FROM versoes_publicadas WHERE id = $1`, [p1.vp])
  igual(vp.length, 1, 'versão publicada')
})

// Exclusão de conta (RF-032, decisão 5)
const m3 = await manuscrito(revista, autora, 'Não publicado da autora')
const m4 = await manuscrito(revista, outra, 'Da outra autora, com o coautor')
await q(`INSERT INTO autores_manuscrito (manuscrito_id, ordem, usuario_id, nome) VALUES ($1, 2, $2, 'Coautor Sintético')`, [m4, coautor])
await q(`INSERT INTO autores_manuscrito (manuscrito_id, ordem, usuario_id, nome) VALUES ($1, 3, $2, 'Autora Sintética')`, [m4, autora])
await ok('excluir a conta anonimiza a pessoa, expurga o não publicado e mantém a publicação', async () => {
  await q(`SELECT excluir_conta($1)`, [autora])
  const u = await um(`SELECT nome, email, papel, deleted_at IS NOT NULL AS apagada FROM usuarios WHERE id = $1`, [autora])
  igual(u, { nome: null, email: null, papel: 'removido', apagada: true }, 'usuário')
  igual((await q(`SELECT 1 FROM manuscritos WHERE id = $1`, [m3])).length, 0, 'manuscrito não publicado')
  igual((await q(`SELECT 1 FROM publicacoes WHERE manuscrito_id = $1`, [m1])).length, 1, 'publicação')
  igual((await q(`SELECT 1 FROM sessoes WHERE usuario_id = $1`, [autora])).length, 0, 'sessões')
  const coaut = await um(`SELECT usuario_id, nome FROM autores_manuscrito WHERE manuscrito_id = $1 AND ordem = 3`, [m4])
  igual(coaut, { usuario_id: null, nome: 'Autora Sintética' }, 'coautoria em manuscrito de outra pessoa')
  igual((await q(`SELECT tipo FROM expurgos WHERE alvo_id IN ($1, $2) ORDER BY tipo`, [autora, m3])).map((r) => r.tipo),
    ['conta', 'manuscrito'], 'lista de expurgos')
})

await ok('auditoria guarda nomes de colunas, nunca valores', async () => {
  const a = (await dono.query(`SELECT colunas FROM auditoria WHERE tabela = 'usuarios' AND registro_id = $1 AND acao = 'update' ORDER BY id DESC LIMIT 1`, [autora])).rows[0]
  if (!a.colunas.includes('email') || JSON.stringify(a).includes('autora@exemplo.test')) throw new Error(JSON.stringify(a))
})

await ok('rotina da noite roda', async () => {
  const r = await um('SELECT expurgar_vencidos() AS r')
  if (typeof r.r.sessoes !== 'number') throw new Error(JSON.stringify(r))
})
await ok('refazer expurgos depois de restaurar roda sem duplicar a lista', async () => {
  const antes = (await um('SELECT count(*)::int AS n FROM expurgos')).n
  await q('SELECT refazer_expurgos()')
  igual((await um('SELECT count(*)::int AS n FROM expurgos')).n, antes, 'linhas em expurgos')
})

await api.query('BEGIN')
await ok('métrica do dia entra', () =>
  q(`INSERT INTO metricas_diarias (dia, revista_id, tipo, contagem) VALUES (current_date, $1, 'visita_registro', 1)`, [revista]))
await recusa('métrica repetida com detalhe vazio é recusada', () =>
  q(`INSERT INTO metricas_diarias (dia, revista_id, tipo, contagem) VALUES (current_date, $1, 'visita_registro', 1)`, [revista]))
await recusa('a API não lê a auditoria', () => q('SELECT * FROM auditoria'))
await api.query('COMMIT')

await api.end()
await dono.end()
console.log(falhas === 0 ? '\nTodas as verificações passaram.' : `\n${falhas} verificação(ões) falharam.`)
process.exit(falhas === 0 ? 0 : 1)
