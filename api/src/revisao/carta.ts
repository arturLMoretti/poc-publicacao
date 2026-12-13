// Reenvio com carta de resposta (RF-013, RF-014, RF-027; FL-003). Depois de uma decisão de revisão, o autor edita o
// texto e responde cada ponto; texto e respostas são guardados juntos, para o trecho de "alterei" sempre achar a seção.
// No envio a API refaz as cinco checagens: com avisos, o autor confirma, e os avisos vão para a linha do tempo.
// Lê a carta enviada quem é autor ou editor, e o revisor que aceitou a rodada seguinte, só com os pontos dele (AM-010).
import type { z } from 'zod'
import { checarCarta, type AcaoResposta, type CartaEmEdicao, type CartaEnviada, type pedidoCarta, type pedidoReenvio } from '@poc/compartilhado/carta.ts'
import type { Recomendacao } from '@poc/compartilhado/revisao.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { dataDoAviso } from '../autenticacao/contas.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoAutor, abrirManuscrito, type LinhaManuscrito } from '../manuscritos/acesso.ts'
import { lerRascunho, secoesDoModelo, secoesGravadas } from '../manuscritos/rascunho.ts'
import { conferirFaltas, gravarVersao } from '../manuscritos/submissao.ts'
import { avisarEditores, registrarEvento, resumir } from './comum.ts'
import { emDias, mudarEtapa } from './etapas.ts'
import { pontosDaRodada, rotulosAntesDe, type PontoDaRodada } from './pontos.ts'
import { contar } from '../metricas/contar.ts'

type Leitor = Banco | Transacao
type Secao = { chave: string; titulo: string; texto: string }

const foraDaEtapa = () => new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'O manuscrito não está esperando uma nova versão.' }])

// A última rodada, que precisa ter pedido revisão, com a versão comentada.
async function rodadaDaRevisao(banco: Leitor, m: LinhaManuscrito) {
  if (m.etapa !== 'revisao_autor') throw foraDaEtapa()
  return banco
    .selectFrom('rodadas as r')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .select(['r.id', 'r.numero', 'r.decisao', 'r.mensagem_decisao', 'r.prazo_resposta_em', 'v.numero as versao', 'v.secoes'])
    .where('r.manuscrito_id', '=', m.id)
    .orderBy('r.numero', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow()
}
type Rodada = Awaited<ReturnType<typeof rodadaDaRevisao>>

function conferirPrazo(r: Rodada, agora = new Date()) {
  if (r.prazo_resposta_em && r.prazo_resposta_em < agora) {
    throw new ErroApi('conflito', [{ campo: 'prazo', mensagem: `O prazo para reenviar terminou em ${dataDoAviso(r.prazo_resposta_em)}. Fale com o editor para reabrir.` }])
  }
}

async function cartaDa(banco: Leitor, rodadaId: string) {
  return banco.selectFrom('cartas_resposta').select(['id', 'situacao']).where('rodada_id', '=', rodadaId).executeTakeFirst()
}

async function respostasDa(banco: Leitor, cartaId: string | undefined) {
  if (!cartaId) return []
  return banco.selectFrom('respostas_ponto').select(['ponto_id', 'acao', 'texto', 'secao', 'trecho_inicio', 'trecho_fim']).where('carta_id', '=', cartaId).execute()
}
type LinhaResposta = Awaited<ReturnType<typeof respostasDa>>[number]

const trechoEm = (secoes: Secao[], r: LinhaResposta) => {
  const texto = secoes.find((s) => s.chave === r.secao)?.texto
  return texto !== undefined && r.trecho_inicio !== null && r.trecho_fim !== null ? texto.slice(r.trecho_inicio, r.trecho_fim) : null
}

function respostaDe(r: LinhaResposta | undefined, secoes: Secao[]) {
  if (!r) return null
  // O banco só aceita as ações da lista (CHECK da migração 0005).
  return { acao: r.acao as AcaoResposta, texto: r.texto, secao: r.secao, trecho: trechoEm(secoes, r) }
}

// Tudo o que o autor vê e a checagem lê, a partir do texto em edição.
async function montarCarta(banco: Leitor, m: LinhaManuscrito) {
  const rodada = await rodadaDaRevisao(banco, m)
  const carta = await cartaDa(banco, rodada.id)
  const pontos = await pontosDaRodada(banco, rodada.id)
  const respostas = await respostasDa(banco, carta?.id)
  const rascunho = await lerRascunho(banco, m)
  const antes = secoesGravadas(rodada.secoes)
  const porPonto = new Map(respostas.map((r) => [r.ponto_id, r]))
  const itens = pontos.map((p) => ({ ...p.ponto, inicio: p.inicio, fim: p.fim, resposta: respostaDe(porPonto.get(p.id), rascunho.secoes) }))
  const rotulosAnteriores = await rotulosAntesDe(banco, m.id, rodada.numero)
  const avisos = checarCarta({
    pontos: itens.map((i) => ({ rotulo: i.rotulo, secao: i.secao, inicio: i.inicio, fim: i.fim })),
    respostas: itens.flatMap((i) => (i.resposta ? [{ ponto: i.rotulo, ...i.resposta }] : [])),
    antes,
    depois: rascunho.secoes,
    rotulosAnteriores,
  })
  return { rodada, carta, pontos, rascunho, antes, itens, rotulosAnteriores, avisos }
}

export async function lerCarta(banco: Banco, usuario: Usuario, id: string): Promise<CartaEmEdicao> {
  const { manuscrito: m, papel } = await abrirManuscrito(banco, usuario, id)
  if (papel !== 'autor') throw new ErroApi('sem_acesso')
  const c = await montarCarta(banco, m)
  const r = c.rascunho
  const texto = { titulo: r.titulo, resumo: r.resumo, palavrasChave: r.palavrasChave, declaracaoConflito: r.declaracaoConflito, resumoSimples: r.resumoSimples, secoes: r.secoes }
  return {
    rodada: c.rodada.numero,
    versao: c.rodada.versao,
    // O banco só aceita as decisões da lista (CHECK da migração 0005).
    decisao: c.rodada.decisao as Recomendacao,
    mensagem: c.rodada.mensagem_decisao ?? '',
    prazoRespostaEm: c.rodada.prazo_resposta_em?.toISOString() ?? null,
    texto,
    secoesAnteriores: c.antes,
    pontos: c.itens,
    rotulosAnteriores: c.rotulosAnteriores,
    avisos: c.avisos,
  }
}

async function abrirParaReenviar(trx: Transacao, usuario: Usuario, id: string) {
  const m = await abrirComoAutor(trx, usuario, id)
  const rodada = await rodadaDaRevisao(trx, m)
  conferirPrazo(rodada)
  return { m, rodada }
}

async function garantirCarta(trx: Transacao, rodadaId: string) {
  const existente = await cartaDa(trx, rodadaId)
  if (existente) return existente.id
  const nova = await trx.insertInto('cartas_resposta').values({ rodada_id: rodadaId }).returning('id').executeTakeFirstOrThrow()
  return nova.id
}

type Pedido = z.output<typeof pedidoCarta>

// Liga cada resposta ao ponto da rodada e acha o trecho de "alterei" na seção do texto que está sendo guardado.
function linhasDeResposta(pedido: Pedido, pontos: PontoDaRodada[], cartaId: string) {
  const secoes = secoesDoModelo(pedido.texto.secoes)
  return pedido.respostas.map((r) => {
    const ponto = pontos.find((p) => p.ponto.rotulo === r.ponto)
    if (!ponto) throw new ErroApi('entrada_invalida', [{ campo: 'respostas', mensagem: `O ponto ${r.ponto} não é desta rodada.` }])
    const base = { carta_id: cartaId, ponto_id: ponto.id, acao: r.acao, texto: r.texto, secao: null, trecho_inicio: null, trecho_fim: null }
    if (r.acao !== 'alterei' || !r.secao || !r.trecho) return base
    const secao = secoes.find((s) => s.chave === r.secao)
    const inicio = secao ? secao.texto.indexOf(r.trecho) : -1
    if (!secao || inicio < 0) throw new ErroApi('entrada_invalida', [{ campo: 'respostas', mensagem: `O trecho de ${r.ponto} não foi encontrado na seção ${secao?.titulo ?? r.secao}.` }])
    return { ...base, secao: r.secao, trecho_inicio: inicio, trecho_fim: inicio + r.trecho.length }
  })
}

export async function salvarCarta(trx: Transacao, usuario: Usuario, id: string, pedido: Pedido) {
  const { m, rodada } = await abrirParaReenviar(trx, usuario, id)
  const t = pedido.texto
  await trx
    .updateTable('manuscritos')
    .set({
      titulo: t.titulo,
      resumo: t.resumo,
      palavras_chave: t.palavrasChave,
      declaracao_conflito_autores: t.declaracaoConflito,
      resumo_simples: t.resumoSimples,
      texto_em_edicao: JSON.stringify(secoesDoModelo(t.secoes)),
      updated_at: new Date(),
    })
    .where('id', '=', m.id)
    .execute()
  const cartaId = await garantirCarta(trx, rodada.id)
  const linhas = linhasDeResposta(pedido, await pontosDaRodada(trx, rodada.id), cartaId)
  await trx.deleteFrom('respostas_ponto').where('carta_id', '=', cartaId).execute()
  if (linhas.length > 0) await trx.insertInto('respostas_ponto').values(linhas).execute()
}

const resumoDosAvisos = (avisos: string[]) => {
  if (avisos.length === 0) return null
  const texto = `Enviada com ${avisos.length} ${avisos.length === 1 ? 'aviso' : 'avisos'}: ${avisos.join(' ')}`
  return texto.length > 500 ? `${texto.slice(0, 497)}...` : texto
}

export async function reenviar(trx: Transacao, usuario: Usuario, id: string, pedido: z.output<typeof pedidoReenvio>) {
  const { m } = await abrirParaReenviar(trx, usuario, id)
  const c = await montarCarta(trx, m)
  conferirFaltas(c.rascunho)
  const avisos = c.avisos.map((a) => a.mensagem)
  if (avisos.length > 0 && !pedido.confirmarAvisos) throw new ErroApi('conflito', avisos.map((mensagem) => ({ campo: 'avisos', mensagem })))
  const agora = new Date()
  const numero = m.versao_atual + 1
  const versaoId = await gravarVersao(trx, m, c.rascunho, { numero, usuarioId: usuario.id, resumoMudancas: pedido.resumoMudancas })
  const cartaId = await garantirCarta(trx, c.rodada.id)
  await trx
    .updateTable('cartas_resposta')
    .set({ situacao: 'enviada', versao_nova_id: versaoId, avisos_ignorados: JSON.stringify(avisos), enviada_em: agora, updated_at: agora })
    .where('id', '=', cartaId)
    .execute()
  await trx.updateTable('manuscritos').set({ versao_atual: numero, updated_at: agora }).where('id', '=', m.id).execute()
  await trx.insertInto('rodadas').values({ manuscrito_id: m.id, numero: c.rodada.numero + 1, versao_id: versaoId }).execute()
  await mudarEtapa(trx, m, 'em_revisao', emDias(m.prazo_aceite_dias + m.prazo_parecer_dias, agora))
  const base = { papel: 'autor' as const, ator: usuario.id, versao: numero, rodada: c.rodada.numero + 1 }
  await registrarEvento(trx, m.id, { ...base, tipo: 'reenviado', visivelPara: ['autor', 'editor', 'revisor'], motivo: resumoDosAvisos(avisos) })
  await avisarEditores(trx, m, 'manuscrito_reenviado', `Nova versão (V${numero}) de '${resumir(m.titulo)}' para a rodada ${c.rodada.numero + 1}.`)
  await contar(trx, { tipo: 'carta_enviada', revistaId: m.revista_id, detalhe: detalheDaCarta(c) }, agora)
}

// Metas do PRD: nenhum ponto sem resposta no envio e ao menos um ponto ligado a um trecho mudado.
const detalheDaCarta = (c: Awaited<ReturnType<typeof montarCarta>>) =>
  `${c.avisos.some((a) => a.tipo === 'sem_resposta') ? 'pendentes' : 'respondidos'}_${c.itens.some((i) => i.resposta?.trecho) ? 'ligado' : 'sem_ligacao'}`

// ---------- leitura da carta enviada ----------

async function cartasEnviadas(banco: Leitor, manuscritoId: string) {
  return banco
    .selectFrom('cartas_resposta as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('versoes as va', 'va.id', 'r.versao_id')
    .innerJoin('versoes as vn', 'vn.id', 'c.versao_nova_id')
    .select(['c.id', 'c.rodada_id', 'c.avisos_ignorados', 'c.enviada_em', 'r.numero', 'va.numero as anterior', 'vn.id as versao_nova_id', 'vn.numero as nova', 'vn.secoes', 'vn.resumo_mudancas'])
    .where('r.manuscrito_id', '=', manuscritoId)
    .where('c.situacao', '=', 'enviada')
    .orderBy('r.numero')
    .execute()
}

// O revisor lê a carta quando aceitou a rodada que revisa a versão nova.
async function versoesDoRevisor(banco: Leitor, manuscritoId: string, usuarioId: string) {
  const linhas = await banco
    .selectFrom('rodadas as r')
    .innerJoin('convites_revisao as c', 'c.rodada_id', 'r.id')
    .select('r.versao_id')
    .where('r.manuscrito_id', '=', manuscritoId)
    .where('c.revisor_id', '=', usuarioId)
    .where('c.situacao', '=', 'aceito')
    .execute()
  return new Set(linhas.map((l) => l.versao_id))
}

const lista = (json: unknown): string[] => (Array.isArray(json) ? json.filter((x): x is string => typeof x === 'string') : [])

export async function lerCartas(banco: Banco, usuario: Usuario, id: string): Promise<CartaEnviada[]> {
  const { papel, numeroRevisor } = await abrirManuscrito(banco, usuario, id)
  const revisor = papel === 'revisor'
  const minhas = revisor ? await versoesDoRevisor(banco, id, usuario.id) : null
  const resultado: CartaEnviada[] = []
  for (const c of await cartasEnviadas(banco, id)) {
    if (minhas && !minhas.has(c.versao_nova_id)) continue
    const secoes = secoesGravadas(c.secoes)
    const porPonto = new Map((await respostasDa(banco, c.id)).map((r) => [r.ponto_id, r]))
    const pontos = (await pontosDaRodada(banco, c.rodada_id)).filter((p) => !revisor || p.ponto.numeroRevisor === numeroRevisor)
    resultado.push({
      rodada: c.numero,
      versaoAnterior: c.anterior,
      versaoNova: c.nova,
      enviadaEm: (c.enviada_em ?? new Date()).toISOString(),
      resumoMudancas: c.resumo_mudancas ?? '',
      avisosIgnorados: revisor ? [] : lista(c.avisos_ignorados),
      itens: pontos.map((p) => ({ ...p.ponto, resposta: respostaDe(porPonto.get(p.id), secoes) })),
    })
  }
  return resultado
}
