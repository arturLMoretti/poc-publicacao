// Visão do editor sobre a revisão e decisão da rodada (RF-008, RF-012; FL-011, FL-012). O editor vê nomes, conflitos
// declarados e notas confidenciais; o autor só recebe os pareceres depois da decisão, numerados e sem nota.
import type { z } from 'zod'
import { REVISOR_REMOVIDO } from '@poc/compartilhado/meus-dados.ts'
import type { ConviteEditor, ParecerLiberado, RevisaoEditor, RodadaDecidida, pedidoDecisao } from '@poc/compartilhado/revisao.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoEditor, abrirManuscrito, type LinhaManuscrito } from '../manuscritos/acesso.ts'
import { avisarAutores, contarEntregues, convitesEmAberto, registrarEvento, resumir, rodadaAberta } from './comum.ts'
import { fecharConvite } from './convites.ts'
import { emDias, mudarEtapa } from './etapas.ts'
import { atendimentosDe } from './conferencia.ts'
import { pontosDe } from './parecer.ts'
import { contar } from '../metricas/contar.ts'

type Leitor = Banco | Transacao
type Recomendacao = ParecerLiberado['recomendacao']

async function pareceresEntregues(banco: Leitor, rodadaId: string) {
  return banco
    .selectFrom('pareceres as p')
    .innerJoin('convites_revisao as c', 'c.id', 'p.convite_id')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('acesso as a', (j) => j.onRef('a.manuscrito_id', '=', 'r.manuscrito_id').onRef('a.usuario_id', '=', 'c.revisor_id').on('a.papel', '=', 'revisor'))
    .leftJoin('notas_editor as n', 'n.parecer_id', 'p.id')
    .select(['p.id', 'p.convite_id', 'p.resumo_trabalho', 'p.pontos_maiores', 'p.pontos_menores', 'p.pontos_fortes', 'p.recomendacao', 'p.entregue_em'])
    .select(['a.numero_revisor', 'n.texto as nota'])
    .where('c.rodada_id', '=', rodadaId)
    .where('p.situacao', '=', 'entregue')
    .orderBy('a.numero_revisor')
    .execute()
}

type LinhaParecer = Awaited<ReturnType<typeof pareceresEntregues>>[number]

async function liberados(banco: Leitor, linhas: LinhaParecer[]) {
  const ids = linhas.map((l) => l.id)
  const pontos = await pontosDe(banco, ids)
  const atendimentos = await atendimentosDe(banco, ids)
  return linhas.map((l) => ({
    linha: l,
    parecer: {
      numeroRevisor: l.numero_revisor ?? 0,
      resumoTrabalho: l.resumo_trabalho,
      pontosMaiores: l.pontos_maiores,
      pontosMenores: l.pontos_menores,
      pontosFortes: l.pontos_fortes,
      recomendacao: l.recomendacao as Recomendacao,
      pontos: pontos.filter((p) => p.parecerId === l.id).map(({ parecerId: _, ...p }) => p),
      atendimentos: atendimentos.filter((a) => a.parecerId === l.id).map(({ parecerId: _, ...a }) => a),
    } satisfies ParecerLiberado,
  }))
}

// A rodada mais recente, aberta ou decidida.
async function ultimaRodada(banco: Leitor, manuscritoId: string) {
  return banco
    .selectFrom('rodadas as r')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .select(['r.id', 'r.numero', 'r.decisao', 'v.numero as versao'])
    .where('r.manuscrito_id', '=', manuscritoId)
    .orderBy('r.numero', 'desc')
    .limit(1)
    .executeTakeFirst()
}

export async function lerRevisaoEditor(banco: Banco, usuario: Usuario, id: string): Promise<RevisaoEditor> {
  const { papel } = await abrirManuscrito(banco, usuario, id)
  if (papel !== 'editor') throw new ErroApi('sem_acesso')
  const rodada = await ultimaRodada(banco, id)
  if (!rodada) return { rodada: null, convites: [] }
  const convites = await banco
    .selectFrom('convites_revisao as c')
    .innerJoin('usuarios as u', 'u.id', 'c.revisor_id')
    .leftJoin('acesso as a', (j) => j.on('a.manuscrito_id', '=', id).onRef('a.usuario_id', '=', 'c.revisor_id').on('a.papel', '=', 'revisor'))
    .select(['c.id', 'c.revisor_id', 'u.nome', 'c.situacao', 'c.alerta_conflito', 'c.prazo_aceite_em', 'c.prazo_parecer_em', 'c.respondido_em'])
    .select(['c.tem_conflito', 'c.descricao_conflito', 'c.motivo_recusa', 'a.numero_revisor'])
    .where('c.rodada_id', '=', rodada.id)
    .orderBy('c.created_at')
    .execute()
  const pareceres = await liberados(banco, await pareceresEntregues(banco, rodada.id))
  const porConvite = new Map(pareceres.map((p) => [p.linha.convite_id, p]))
  return {
    // O banco só aceita as decisões da lista (CHECK da migração 0005).
    rodada: { numero: rodada.numero, versao: rodada.versao, decisao: rodada.decisao as Recomendacao },
    convites: convites.map((c) => paraConviteEditor(c, porConvite.get(c.id))),
  }
}

type LinhaConvite = {
  id: string; revisor_id: string; nome: string | null; situacao: string; alerta_conflito: string | null; numero_revisor: number | null
  prazo_aceite_em: Date | null; prazo_parecer_em: Date | null; respondido_em: Date | null
  tem_conflito: boolean | null; descricao_conflito: string | null; motivo_recusa: string | null
}

const iso = (d: Date | null) => d?.toISOString() ?? null

function paraConviteEditor(c: LinhaConvite, p: Awaited<ReturnType<typeof liberados>>[number] | undefined): ConviteEditor {
  return {
    id: c.id,
    revisor: { id: c.revisor_id, nome: c.nome ?? REVISOR_REMOVIDO },
    numeroRevisor: c.situacao === 'aceito' ? c.numero_revisor : null,
    // O banco só aceita as situações e alertas da lista (CHECK da migração 0005).
    situacao: c.situacao as ConviteEditor['situacao'],
    alerta: c.alerta_conflito as ConviteEditor['alerta'],
    prazoAceiteEm: iso(c.prazo_aceite_em),
    prazoParecerEm: iso(c.prazo_parecer_em),
    respondidoEm: iso(c.respondido_em),
    temConflito: c.tem_conflito,
    descricaoConflito: c.descricao_conflito,
    motivoRecusa: c.motivo_recusa,
    parecer: p ? { ...p.parecer, notaEditor: p.linha.nota, entregueEm: (p.linha.entregue_em ?? new Date()).toISOString() } : null,
  }
}

// Pareceres das rodadas já decididas, para autor e editor. O revisor não vê os pareceres dos outros.
export async function lerPareceresLiberados(banco: Banco, usuario: Usuario, id: string): Promise<RodadaDecidida[]> {
  const { papel } = await abrirManuscrito(banco, usuario, id)
  if (papel === 'revisor') throw new ErroApi('sem_acesso')
  const rodadas = await banco
    .selectFrom('rodadas as r')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .select(['r.id', 'r.numero', 'r.decisao', 'r.mensagem_decisao', 'r.decidida_em', 'v.numero as versao'])
    .where('r.manuscrito_id', '=', id)
    .where('r.decisao', 'is not', null)
    .orderBy('r.numero')
    .execute()
  const resultado: RodadaDecidida[] = []
  for (const r of rodadas) {
    const pareceres = await liberados(banco, await pareceresEntregues(banco, r.id))
    resultado.push({
      numero: r.numero,
      versao: r.versao,
      decisao: r.decisao as RodadaDecidida['decisao'],
      mensagem: r.mensagem_decisao ?? '',
      decididaEm: (r.decidida_em ?? new Date()).toISOString(),
      pareceres: pareceres.map((p) => p.parecer),
    })
  }
  return resultado
}

const ETAPA_DA_DECISAO = new Map([
  ['aceitar', 'aceito'],
  ['revisao_menor', 'revisao_autor'],
  ['revisao_maior', 'revisao_autor'],
  ['recusar', 'recusado'],
] as const)

const TEXTO_DA_DECISAO = new Map([
  ['aceitar', 'foi aceito'],
  ['revisao_menor', 'precisa de revisão menor'],
  ['revisao_maior', 'precisa de revisão maior'],
  ['recusar', 'foi recusado'],
] as const)

async function fecharEmAberto(trx: Transacao, m: LinhaManuscrito, rodadaId: string, ator: string) {
  for (const c of await convitesEmAberto(trx, rodadaId)) await fecharConvite(trx, m, c, { motivo: 'Cancelado pela decisão do editor', ator })
}

export async function decidir(trx: Transacao, usuario: Usuario, id: string, pedido: z.output<typeof pedidoDecisao>) {
  const m = await abrirComoEditor(trx, usuario, id)
  const rodada = await rodadaAberta(trx, id)
  if (!rodada || !['em_revisao', 'decisao_editor'].includes(m.etapa)) {
    throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'O manuscrito não está numa etapa que permita decidir.' }])
  }
  if ((await contarEntregues(trx, rodada.id)) === 0 && pedido.decisao !== 'recusar') {
    throw new ErroApi('entrada_invalida', [{ campo: 'decisao', mensagem: 'Sem parecer entregue, só é possível recusar.' }])
  }
  await fecharEmAberto(trx, m, rodada.id, usuario.id)
  const agora = new Date()
  const etapa = ETAPA_DA_DECISAO.get(pedido.decisao) ?? 'recusado'
  const prazo = etapa === 'revisao_autor' ? emDias(m.prazo_resposta_autor_dias, agora) : null
  await trx
    .updateTable('rodadas')
    .set({ decisao: pedido.decisao, mensagem_decisao: pedido.mensagem, decidida_por: usuario.id, decidida_em: agora, prazo_resposta_em: prazo, updated_at: agora })
    .where('id', '=', rodada.id)
    .execute()
  await mudarEtapa(trx, m, etapa, prazo)
  await contar(trx, { tipo: 'decisao_tomada', revistaId: m.revista_id, detalhe: pedido.decisao }, agora)
  await registrarEvento(trx, id, { tipo: 'decisao_editor', papel: 'editor', ator: usuario.id, visivelPara: ['autor', 'editor', 'revisor'], rodada: rodada.numero, versao: rodada.versao })
  await avisarAutores(trx, m, 'decisao_editor', `'${resumir(m.titulo)}' ${TEXTO_DA_DECISAO.get(pedido.decisao) ?? ''}. Leia a decisão e os pareceres.`)
}
