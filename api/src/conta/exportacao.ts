// Exportar meus dados (RF-031; FL-017; AM-023). O pedido entra como 'pedida'; o arquivo é gerado logo depois, fora do
// pedido HTTP, e a rotina diária pega o que ficou para trás, dentro das 24 horas do RF-031. O arquivo fica numa pasta
// que nenhum servidor serve, com nome aleatório, e sai 7 dias depois de pronto. Só o dono baixa, com a senha.
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DIAS_EXPORTACAO, MENSAGEM_EXPORTACAO_EM_PREPARO, MENSAGEM_EXPORTACAO_FALHOU, MENSAGEM_EXPORTACAO_PRONTA, type Exportacao } from '@poc/compartilhado/meus-dados.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import { emTransacao, type Banco, type Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { iso, isoOuNulo, lerMeusDados, type Leitor } from './meus-dados.ts'

export const PASTA_EXPORTACOES_PADRAO = join(tmpdir(), 'req-exportacoes')
const NOME_ARQUIVO = /^[0-9a-f]{32}\.json$/
const DIA = 24 * 60 * 60 * 1000

// O nome vem do banco; mesmo assim só um nome no formato gerado aqui vira caminho.
function caminho(pasta: string, nome: string) {
  if (!NOME_ARQUIVO.test(nome)) throw new Error('nome de arquivo de exportação inválido')
  return join(pasta, nome)
}

export async function apagarArquivos(pasta: string, nomes: ReadonlyArray<string | null>) {
  for (const nome of nomes) {
    if (nome) await rm(caminho(pasta, nome), { force: true })
  }
}

export async function lerExportacao(banco: Leitor, usuarioId: string): Promise<Exportacao> {
  const e = await banco
    .selectFrom('exportacoes_dados')
    .select(['situacao', 'pedida_em', 'pronta_em', 'expira_em'])
    .where('usuario_id', '=', usuarioId)
    .orderBy('pedida_em', 'desc')
    .executeTakeFirst()
  if (!e) return { situacao: null, pedidaEm: null, prontaEm: null, expiraEm: null }
  return { situacao: e.situacao as Exportacao['situacao'], pedidaEm: iso(e.pedida_em), prontaEm: isoOuNulo(e.pronta_em), expiraEm: isoOuNulo(e.expira_em) }
}

// Um pedido por vez (índice exportacoes_uma_pedida). O pedido novo substitui o arquivo anterior; devolve os nomes a apagar
// depois que a transação fechar.
export async function pedirExportacao(trx: Transacao, usuarioId: string) {
  const anteriores = await trx.selectFrom('exportacoes_dados').select(['id', 'situacao', 'caminho_arquivo']).where('usuario_id', '=', usuarioId).forUpdate().execute()
  if (anteriores.some((a) => a.situacao === 'pedida')) throw new ErroApi('conflito', [{ campo: 'exportacao', mensagem: MENSAGEM_EXPORTACAO_EM_PREPARO }])
  if (anteriores.length > 0) await trx.deleteFrom('exportacoes_dados').where('usuario_id', '=', usuarioId).execute()
  await trx.insertInto('exportacoes_dados').values({ usuario_id: usuarioId }).execute()
  return anteriores.map((a) => a.caminho_arquivo)
}

async function versoesDosManuscritos(trx: Transacao, usuarioId: string) {
  return trx
    .selectFrom('versoes as v')
    .innerJoin('acesso as ac', 'ac.manuscrito_id', 'v.manuscrito_id')
    .select(['v.manuscrito_id', 'v.numero', 'v.titulo', 'v.resumo', 'v.resumo_simples', 'v.palavras_chave', 'v.secoes', 'v.autores', 'v.licenca', 'v.declaracao_conflito_autores', 'v.resumo_mudancas', 'v.created_at'])
    .where('ac.usuario_id', '=', usuarioId)
    .where('ac.papel', '=', 'autor')
    .where('ac.revogado_em', 'is', null)
    .orderBy('v.manuscrito_id')
    .orderBy('v.numero')
    .execute()
}

// Os rascunhos que a pessoa criou: o texto em edição ainda não virou versão.
async function rascunhos(trx: Transacao, usuarioId: string) {
  return trx.selectFrom('manuscritos').select(['id', 'titulo', 'resumo', 'resumo_simples', 'palavras_chave', 'texto_em_edicao', 'updated_at']).where('criado_por', '=', usuarioId).where('etapa', '=', 'rascunho').execute()
}

// Os pareceres que a pessoa escreveu, com os pontos. Nada dos outros revisores nem as notas do editor.
async function pareceresEscritos(trx: Transacao, usuarioId: string) {
  const pareceres = await trx
    .selectFrom('pareceres as pa')
    .innerJoin('convites_revisao as c', 'c.id', 'pa.convite_id')
    .innerJoin('rodadas as rd', 'rd.id', 'c.rodada_id')
    .innerJoin('manuscritos as m', 'm.id', 'rd.manuscrito_id')
    .select(['pa.id', 'm.titulo', 'rd.numero as rodada', 'pa.situacao', 'pa.recomendacao', 'pa.resumo_trabalho', 'pa.pontos_fortes', 'pa.pontos_maiores', 'pa.pontos_menores', 'pa.entregue_em'])
    .where('c.revisor_id', '=', usuarioId)
    .execute()
  const ids = pareceres.map((p) => p.id)
  const pontos = ids.length === 0 ? [] : await trx.selectFrom('pontos').select(['parecer_id', 'numero', 'tipo', 'secao', 'trecho_texto', 'texto']).where('parecer_id', 'in', ids).orderBy('numero').execute()
  return pareceres.map(({ id, ...p }) => ({ ...p, pontos: pontos.filter((pt) => pt.parecer_id === id).map(({ parecer_id: _, ...pt }) => pt) }))
}

async function avisosRecebidos(trx: Transacao, usuarioId: string) {
  return trx.selectFrom('avisos').select(['tipo', 'texto', 'link', 'lido_em', 'created_at']).where('usuario_id', '=', usuarioId).orderBy('created_at').execute()
}

export async function montarExportacao(trx: Transacao, usuarioId: string, agora = new Date()) {
  const [meusDados, versoes, emEdicao, pareceres, avisos] = await Promise.all([
    lerMeusDados(trx, usuarioId),
    versoesDosManuscritos(trx, usuarioId),
    rascunhos(trx, usuarioId),
    pareceresEscritos(trx, usuarioId),
    avisosRecebidos(trx, usuarioId),
  ])
  return { formato: 'poc-publicacao/meus-dados', versaoFormato: 1, geradoEm: agora.toISOString(), ...meusDados, versoes, rascunhos: emEdicao, pareceres, avisos }
}

async function gravarArquivo(pasta: string, conteudo: unknown) {
  const nome = `${randomBytes(16).toString('hex')}.json`
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a pasta vem da configuração, não do pedido.
  await mkdir(pasta, { recursive: true, mode: 0o700 })
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- nome aleatório gerado na linha acima, numa pasta fixa da configuração.
  await writeFile(caminho(pasta, nome), JSON.stringify(conteudo, null, 2), { mode: 0o600, flag: 'wx' })
  return nome
}

// Gera um pedido em aberto, se houver. SKIP LOCKED deixa a rotina e o pedido HTTP rodarem juntos sem gerar duas vezes.
async function gerarUma(banco: Banco, pasta: string, agora: Date) {
  let nome: string | null = null
  let pedidoId: string | null = null
  try {
    return await emTransacao(banco, null, async (trx) => {
      const pedido = await trx.selectFrom('exportacoes_dados').select(['id', 'usuario_id']).where('situacao', '=', 'pedida').orderBy('pedida_em').limit(1).forUpdate().skipLocked().executeTakeFirst()
      if (!pedido) return false
      pedidoId = pedido.id
      nome = await gravarArquivo(pasta, await montarExportacao(trx, pedido.usuario_id, agora))
      const expiraEm = new Date(agora.getTime() + DIAS_EXPORTACAO * DIA)
      await trx.updateTable('exportacoes_dados').set({ situacao: 'pronta', pronta_em: agora, caminho_arquivo: nome, expira_em: expiraEm, updated_at: agora }).where('id', '=', pedido.id).execute()
      await avisarComLink(trx, pedido.usuario_id, { tipo: 'exportacao_pronta', texto: MENSAGEM_EXPORTACAO_PRONTA, link: '/meus-dados' })
      return true
    })
  } catch (erro) {
    await apagarArquivos(pasta, [nome])
    if (pedidoId) await marcarFalha(banco, pedidoId)
    throw erro
  }
}

async function marcarFalha(banco: Banco, pedidoId: string) {
  await emTransacao(banco, null, async (trx) => {
    const pedido = await trx.updateTable('exportacoes_dados').set({ situacao: 'falhou', updated_at: new Date() }).where('id', '=', pedidoId).where('situacao', '=', 'pedida').returning('usuario_id').executeTakeFirst()
    if (pedido) await avisarComLink(trx, pedido.usuario_id, { tipo: 'exportacao_falhou', texto: MENSAGEM_EXPORTACAO_FALHOU, link: '/meus-dados' })
  })
}

export async function gerarExportacoesPendentes(banco: Banco, pasta: string, agora = new Date()) {
  let geradas = 0
  while (await gerarUma(banco, pasta, agora)) geradas += 1
  return geradas
}

// AM-023: só o dono, só pronta e dentro dos 7 dias. Qualquer outro caso responde como inexistente.
export async function lerArquivoExportacao(banco: Banco, pasta: string, usuarioId: string, agora = new Date()) {
  const e = await banco
    .selectFrom('exportacoes_dados')
    .select('caminho_arquivo')
    .where('usuario_id', '=', usuarioId)
    .where('situacao', '=', 'pronta')
    .where('expira_em', '>', agora)
    .executeTakeFirst()
  if (!e?.caminho_arquivo) throw new ErroApi('sem_acesso')
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- caminho() só aceita o nome aleatório gerado aqui.
  return readFile(caminho(pasta, e.caminho_arquivo))
}

// Rotina diária: o arquivo sai 7 dias depois de pronto, e o pedido que falhou também some depois de 7 dias.
export async function apagarExportacoesVencidas(banco: Banco, pasta: string, agora = new Date()) {
  const limiteFalha = new Date(agora.getTime() - DIAS_EXPORTACAO * DIA)
  const vencidas = await emTransacao(banco, null, (trx) =>
    trx
      .deleteFrom('exportacoes_dados')
      .where((eb) => eb.or([eb.and([eb('situacao', '=', 'pronta'), eb('expira_em', '<=', agora)]), eb.and([eb('situacao', '=', 'falhou'), eb('pedida_em', '<=', limiteFalha)])]))
      .returning('caminho_arquivo')
      .execute(),
  )
  await apagarArquivos(pasta, vencidas.map((v) => v.caminho_arquivo))
  return vencidas.length
}
