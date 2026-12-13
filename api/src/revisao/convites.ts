// Convites de revisão (RF-008, RF-009; FL-007, FL-011). O editor convida revisores da revista; autor não pode ser
// convidado e a mesma pessoa não é convidada duas vezes na rodada. Mesma afiliação de um autor ou coautoria anterior
// geram alerta, e o editor pode seguir. O revisor lê título, resumo e prazo antes de aceitar; o texto só depois.
import { sql } from 'kysely'
import type { z } from 'zod'
import type { Candidato, MeuConvite, pedidoResposta } from '@poc/compartilhado/revisao.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { avisarComLink, dataDoAviso } from '../autenticacao/contas.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoEditor, abrirManuscrito, type LinhaManuscrito, travarManuscrito } from '../manuscritos/acesso.ts'
import { avisarEditores, conferirTodosEntregues, registrarEvento, resumir, rodadaAberta } from './comum.ts'
import { emDias, mudarEtapa } from './etapas.ts'
import { contar } from '../metricas/contar.ts'

type Leitor = Banco | Transacao
type Alerta = Candidato['alerta']

const indisponivel = () => new ErroApi('sem_acesso')

// Revisores da revista que batem com a busca, com o que impede ou alerta para cada um.
export async function buscarCandidatos(banco: Banco, usuario: Usuario, id: string, busca: string): Promise<Candidato[]> {
  const { manuscrito: m, papel } = await abrirManuscrito(banco, usuario, id)
  if (papel !== 'editor') throw new ErroApi('sem_acesso')
  const padrao = `%${busca.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const pessoas = await banco
    .selectFrom('membros_revista as mr')
    .innerJoin('usuarios as u', 'u.id', 'mr.usuario_id')
    .select(['u.id', 'u.nome', 'u.afiliacao'])
    .where('mr.revista_id', '=', m.revista_id)
    .where('mr.papel', '=', 'revisor')
    .where('u.papel', '!=', 'removido')
    .where(sql<boolean>`u.nome ILIKE ${padrao}`)
    .orderBy('u.nome')
    .limit(30)
    .execute()
  const resultado: Candidato[] = []
  for (const p of pessoas) {
    resultado.push({ id: p.id, nome: p.nome ?? '', afiliacao: p.afiliacao, bloqueio: await bloqueioDe(banco, m.id, p.id), alerta: await alertaDe(banco, m.id, p) })
  }
  return resultado
}

async function bloqueioDe(banco: Leitor, manuscritoId: string, pessoaId: string): Promise<Candidato['bloqueio']> {
  const autor = await banco.selectFrom('acesso').select('usuario_id').where('manuscrito_id', '=', manuscritoId).where('usuario_id', '=', pessoaId).where('papel', '=', 'autor').executeTakeFirst()
  if (autor) return 'autor'
  const rodada = await rodadaAberta(banco, manuscritoId)
  if (!rodada) return null
  const convite = await banco.selectFrom('convites_revisao').select('id').where('rodada_id', '=', rodada.id).where('revisor_id', '=', pessoaId).executeTakeFirst()
  return convite ? 'ja_convidado' : null
}

// Decisão 1 do esquema: mesma afiliação de um autor deste manuscrito, ou coautoria com um deles em outro manuscrito.
async function alertaDe(banco: Leitor, manuscritoId: string, p: { id: string; afiliacao: string | null }): Promise<Alerta> {
  const mesma = p.afiliacao
    ? await banco
        .selectFrom('autores_manuscrito')
        .select('ordem')
        .where('manuscrito_id', '=', manuscritoId)
        .where(sql<boolean>`lower(trim(afiliacao)) = lower(trim(${p.afiliacao}))`)
        .executeTakeFirst()
    : undefined
  const coautoria = await banco
    .selectFrom('autores_manuscrito as eu')
    .innerJoin('autores_manuscrito as outro', 'outro.manuscrito_id', 'eu.manuscrito_id')
    .select('eu.manuscrito_id')
    .where('eu.usuario_id', '=', p.id)
    .where('eu.manuscrito_id', '!=', manuscritoId)
    .where('outro.usuario_id', 'in', (eb) => eb.selectFrom('autores_manuscrito').select('usuario_id').where('manuscrito_id', '=', manuscritoId).where('usuario_id', 'is not', null))
    .executeTakeFirst()
  if (mesma && coautoria) return 'ambos'
  if (mesma) return 'mesma_afiliacao'
  return coautoria ? 'coautoria_anterior' : null
}

async function abrirRodada(trx: Transacao, m: LinhaManuscrito) {
  const aberta = await rodadaAberta(trx, m.id)
  if (aberta) return aberta
  const versao = await trx.selectFrom('versoes').select(['id', 'numero']).where('manuscrito_id', '=', m.id).where('numero', '=', m.versao_atual).executeTakeFirstOrThrow()
  const { max } = await trx.selectFrom('rodadas').select((eb) => eb.fn.max('numero').as('max')).where('manuscrito_id', '=', m.id).executeTakeFirstOrThrow()
  const nova = await trx.insertInto('rodadas').values({ manuscrito_id: m.id, numero: (max ?? 0) + 1, versao_id: versao.id }).returning(['id', 'numero', 'versao_id']).executeTakeFirstOrThrow()
  return { ...nova, versao: versao.numero }
}

const ETAPAS_DE_CONVITE = ['triagem', 'em_revisao', 'decisao_editor']

async function conferirRevisor(trx: Transacao, m: LinhaManuscrito, revisorId: string) {
  const membro = await trx
    .selectFrom('membros_revista as mr')
    .innerJoin('usuarios as u', 'u.id', 'mr.usuario_id')
    .select(['u.id', 'u.nome', 'u.afiliacao'])
    .where('mr.revista_id', '=', m.revista_id)
    .where('mr.papel', '=', 'revisor')
    .where('u.id', '=', revisorId)
    .where('u.papel', '!=', 'removido')
    .executeTakeFirst()
  if (!membro) throw new ErroApi('entrada_invalida', [{ campo: 'revisorId', mensagem: 'Escolha um revisor da revista.' }])
  const bloqueio = await bloqueioDe(trx, m.id, revisorId)
  if (bloqueio === 'autor') throw new ErroApi('entrada_invalida', [{ campo: 'revisorId', mensagem: 'Autores do manuscrito não podem revisá-lo.' }])
  if (bloqueio === 'ja_convidado') throw new ErroApi('conflito', [{ campo: 'revisorId', mensagem: `${membro.nome ?? 'Esta pessoa'} já foi convidado nesta rodada.` }])
  return { ...membro, nome: membro.nome ?? '' }
}

export async function convidar(trx: Transacao, usuario: Usuario, id: string, revisorId: string) {
  const m = await abrirComoEditor(trx, usuario, id)
  if (!ETAPAS_DE_CONVITE.includes(m.etapa)) throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'O manuscrito não está numa etapa que permita convidar revisores.' }])
  const revisor = await conferirRevisor(trx, m, revisorId)
  const agora = new Date()
  const rodada = await abrirRodada(trx, m)
  const base = { papel: 'editor' as const, ator: usuario.id, rodada: rodada.numero, versao: rodada.versao }
  if (m.etapa !== 'em_revisao') {
    if (m.etapa === 'triagem') await registrarEvento(trx, m.id, { ...base, tipo: 'enviado_para_revisao', visivelPara: ['autor', 'editor'] })
    await mudarEtapa(trx, m, 'em_revisao', emDias(m.prazo_aceite_dias + m.prazo_parecer_dias, agora))
  }
  const prazoAceite = emDias(m.prazo_aceite_dias, agora)
  const convite = await trx
    .insertInto('convites_revisao')
    .values({ rodada_id: rodada.id, revisor_id: revisor.id, convidado_por: usuario.id, prazo_aceite_em: prazoAceite, alerta_conflito: await alertaDe(trx, m.id, revisor) })
    .returning('id')
    .executeTakeFirstOrThrow()
  await registrarEvento(trx, m.id, { ...base, tipo: 'revisor_convidado', visivelPara: ['editor'] })
  const texto = `Você foi convidado para revisar '${resumir(m.titulo)}' na revista ${m.revista_nome}. Responda até ${dataDoAviso(prazoAceite)}.`
  await avisarComLink(trx, revisor.id, { tipo: 'convite_revisao', texto, link: `/revisoes/${convite.id}` })
}

// O manuscrito do convite, sem travar: a trava segue a ordem manuscrito, depois convite, em todo caminho.
async function manuscritoDoConvite(trx: Transacao, conviteId: string) {
  const linha = await trx
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .select('r.manuscrito_id')
    .where('c.id', '=', conviteId)
    .executeTakeFirst()
  if (!linha) throw indisponivel()
  return linha.manuscrito_id
}

async function conviteTravado(trx: Transacao, conviteId: string) {
  return trx
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .select(['c.id', 'c.revisor_id', 'c.convidado_por', 'c.situacao', 'c.rodada_id', 'r.numero as rodada', 'r.decisao'])
    .where('c.id', '=', conviteId)
    .forUpdate('c')
    .executeTakeFirstOrThrow()
}

async function parecerDoConvite(trx: Leitor, conviteId: string) {
  return trx.selectFrom('pareceres').select(['id', 'situacao']).where('convite_id', '=', conviteId).executeTakeFirst()
}

async function revogarAcesso(trx: Transacao, manuscritoId: string, revisorId: string) {
  await trx.updateTable('acesso').set({ revogado_em: new Date() }).where('manuscrito_id', '=', manuscritoId).where('usuario_id', '=', revisorId).where('papel', '=', 'revisor').where('revogado_em', 'is', null).execute()
}

// Fecha um convite em aberto: descarta o rascunho de parecer, tira o acesso e avisa o revisor.
type ConviteAberto = { id: string; revisor_id: string; situacao: string }
export async function fecharConvite(trx: Transacao, m: LinhaManuscrito, convite: ConviteAberto, como: { motivo: string; ator: string }) {
  const { motivo, ator } = como
  await trx.updateTable('convites_revisao').set({ situacao: 'cancelado', motivo_cancelamento: motivo }).where('id', '=', convite.id).execute()
  await trx.updateTable('pareceres').set({ situacao: 'descartado' }).where('convite_id', '=', convite.id).where('situacao', '=', 'rascunho').execute()
  if (convite.situacao === 'aceito') await revogarAcesso(trx, m.id, convite.revisor_id)
  await registrarEvento(trx, m.id, { tipo: 'convite_cancelado', papel: 'editor', ator, visivelPara: ['editor'] })
  await avisarComLink(trx, convite.revisor_id, { tipo: 'convite_cancelado', texto: `O convite para revisar '${resumir(m.titulo)}' foi cancelado.`, link: '/revisoes' })
}

export async function cancelarConvite(trx: Transacao, usuario: Usuario, conviteId: string) {
  const m = await abrirComoEditor(trx, usuario, await manuscritoDoConvite(trx, conviteId))
  const convite = await conviteTravado(trx, conviteId)
  const parecer = await parecerDoConvite(trx, convite.id)
  const emAberto = convite.decisao === null && (convite.situacao === 'pendente' || (convite.situacao === 'aceito' && parecer?.situacao !== 'entregue'))
  if (!emAberto) throw new ErroApi('conflito', [{ campo: 'convite', mensagem: 'Este convite não pode mais ser cancelado.' }])
  await fecharConvite(trx, m, convite, { motivo: 'Cancelado pelo editor', ator: usuario.id })
  await conferirTodosEntregues(trx, m, convite.rodada_id)
  return m.id
}

// ---------- visão do revisor ----------
function consultaMeusConvites(banco: Leitor, usuarioId: string) {
  return banco
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .innerJoin('manuscritos as m', 'm.id', 'r.manuscrito_id')
    .innerJoin('revistas as rv', 'rv.id', 'm.revista_id')
    .leftJoin('pareceres as p', 'p.convite_id', 'c.id')
    .select(['c.id', 'c.situacao', 'c.prazo_aceite_em', 'c.prazo_parecer_em', 'c.created_at', 'm.id as manuscrito_id', 'v.titulo', 'v.resumo', 'rv.sigla', 'rv.nome', 'p.situacao as parecer'])
    .where('c.revisor_id', '=', usuarioId)
    .where('c.situacao', 'in', ['pendente', 'aceito'])
    .where('m.deleted_at', 'is', null)
}

type LinhaConvite = Awaited<ReturnType<ReturnType<typeof consultaMeusConvites>['execute']>>[number]

function paraMeuConvite(l: LinhaConvite): MeuConvite {
  return {
    id: l.id,
    manuscrito: { id: l.manuscrito_id, titulo: l.titulo, resumo: l.resumo },
    revista: { sigla: l.sigla, nome: l.nome },
    // O banco só aceita as situações da lista (CHECK da migração 0005).
    situacao: l.situacao as MeuConvite['situacao'],
    prazoAceiteEm: l.prazo_aceite_em?.toISOString() ?? null,
    prazoParecerEm: l.prazo_parecer_em?.toISOString() ?? null,
    parecer: l.parecer === 'rascunho' || l.parecer === 'entregue' ? l.parecer : null,
  }
}

export async function listarMeusConvites(banco: Banco, usuario: Usuario): Promise<MeuConvite[]> {
  const linhas = await consultaMeusConvites(banco, usuario.id).orderBy('c.created_at', 'desc').execute()
  return linhas.map(paraMeuConvite)
}

// Convite de outra pessoa, cancelado ou recusado: a mesma resposta de inexistente.
export async function lerMeuConvite(banco: Leitor, usuario: Usuario, conviteId: string): Promise<MeuConvite> {
  const linha = await consultaMeusConvites(banco, usuario.id).where('c.id', '=', conviteId).executeTakeFirst()
  if (!linha) throw indisponivel()
  return paraMeuConvite(linha)
}

async function concederAcesso(trx: Transacao, manuscritoId: string, revisorId: string, editorId: string) {
  const existente = await trx.selectFrom('acesso').select('numero_revisor').where('manuscrito_id', '=', manuscritoId).where('usuario_id', '=', revisorId).where('papel', '=', 'revisor').executeTakeFirst()
  if (existente) {
    await trx.updateTable('acesso').set({ revogado_em: null }).where('manuscrito_id', '=', manuscritoId).where('usuario_id', '=', revisorId).where('papel', '=', 'revisor').execute()
    return existente.numero_revisor ?? 1
  }
  const { max } = await trx.selectFrom('acesso').select((eb) => eb.fn.max('numero_revisor').as('max')).where('manuscrito_id', '=', manuscritoId).executeTakeFirstOrThrow()
  const numero = (max ?? 0) + 1
  await trx.insertInto('acesso').values({ manuscrito_id: manuscritoId, usuario_id: revisorId, papel: 'revisor', numero_revisor: numero, concedido_por: editorId }).execute()
  return numero
}

export async function responder(trx: Transacao, usuario: Usuario, conviteId: string, resposta: z.output<typeof pedidoResposta>) {
  const m = await travarManuscrito(trx, await manuscritoDoConvite(trx, conviteId))
  const convite = await conviteTravado(trx, conviteId)
  if (convite.revisor_id !== usuario.id || convite.decisao !== null || convite.situacao === 'cancelado') throw indisponivel()
  if (convite.situacao !== 'pendente') throw new ErroApi('conflito', [{ campo: 'convite', mensagem: 'Você já respondeu a este convite.' }])
  const agora = new Date()
  if (!resposta.aceitar) {
    await trx.updateTable('convites_revisao').set({ situacao: 'recusado', respondido_em: agora, motivo_recusa: resposta.motivo }).where('id', '=', convite.id).execute()
    await registrarEvento(trx, m.id, { tipo: 'convite_recusado', papel: 'revisor', ator: usuario.id, visivelPara: ['autor', 'editor'], rodada: convite.rodada })
    await avisarEditores(trx, m, 'convite_recusado', `${usuario.nome} recusou o convite para revisar '${resumir(m.titulo)}'. Motivo: ${resumir(resposta.motivo)}`)
    await conferirTodosEntregues(trx, m, convite.rodada_id)
    await contar(trx, { tipo: 'convite_respondido', revistaId: m.revista_id, detalhe: 'recusado' }, agora)
    return
  }
  await contar(trx, { tipo: 'convite_respondido', revistaId: m.revista_id, detalhe: 'aceito' }, agora)
  const prazoParecer = emDias(m.prazo_parecer_dias, agora)
  await trx
    .updateTable('convites_revisao')
    .set({ situacao: 'aceito', respondido_em: agora, tem_conflito: resposta.temConflito, descricao_conflito: resposta.temConflito ? (resposta.descricaoConflito ?? null) : null, prazo_parecer_em: prazoParecer })
    .where('id', '=', convite.id)
    .execute()
  const numero = await concederAcesso(trx, m.id, usuario.id, convite.convidado_por)
  await registrarEvento(trx, m.id, { tipo: 'convite_aceito', papel: 'revisor', ator: usuario.id, visivelPara: ['autor', 'editor', 'revisor'], numeroRevisor: numero, rodada: convite.rodada })
  if (resposta.temConflito) {
    await avisarEditores(trx, m, 'conflito_declarado', `${usuario.nome} aceitou revisar '${resumir(m.titulo)}' e declarou conflito de interesses. Você pode manter ou cancelar o convite.`)
  }
}
