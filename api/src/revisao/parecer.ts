// Parecer estruturado e pontos presos ao trecho (RF-010, RF-011; FL-008). Só o revisor que aceitou escreve, e só
// enquanto a rodada está aberta. O rascunho é guardado a cada alteração; depois de entregue nada muda (o banco
// também trava). Cada ponto ganha o número R{revisor}.{n} e guarda o trecho da versão em revisão.
import type { z } from 'zod'
import { textoFaltamMarcas, type Marca, type MeuParecerConferido } from '@poc/compartilhado/carta.ts'
import type { MeuParecer, Ponto, pedidoParecer, pedidoPonto } from '@poc/compartilhado/revisao.ts'
import { rotuloPonto } from '@poc/compartilhado/revisao.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirManuscrito, type LinhaManuscrito } from '../manuscritos/acesso.ts'
import { avisarEditores, conferirTodosEntregues, registrarEvento, resumir } from './comum.ts'
import { conferenciaDe, pontosParaConferir } from './conferencia.ts'
import { contar } from '../metricas/contar.ts'
import { lerRoteiro } from '../revistas/roteiro.ts'

type Leitor = Banco | Transacao
type Secao = { chave: string; titulo: string; texto: string }

const naoMuda = () => new ErroApi('conflito', [{ campo: 'parecer', mensagem: 'Parecer entregue não pode ser alterado.' }])

// O convite aceito mais recente desta pessoa no manuscrito, com a rodada e a versão em revisão.
async function meuConvite(banco: Leitor, usuarioId: string, manuscritoId: string, travar = false) {
  const consulta = banco
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .select(['c.id', 'c.prazo_parecer_em', 'r.id as rodada_id', 'r.numero as rodada', 'r.decisao', 'r.versao_id', 'v.numero as versao', 'v.secoes'])
    .where('r.manuscrito_id', '=', manuscritoId)
    .where('c.revisor_id', '=', usuarioId)
    .where('c.situacao', '=', 'aceito')
    .orderBy('r.numero', 'desc')
    .limit(1)
  const convite = await (travar ? consulta.forUpdate('c') : consulta).executeTakeFirst()
  if (!convite) throw new ErroApi('sem_acesso')
  return convite
}

async function abrirComoRevisor(banco: Leitor, usuario: Usuario, id: string, travar = false) {
  const aberto = await abrirManuscrito(banco, usuario, id, travar)
  if (aberto.papel !== 'revisor' || aberto.numeroRevisor === null) throw new ErroApi('sem_acesso')
  const convite = await meuConvite(banco, usuario.id, id, travar)
  return { manuscrito: aberto.manuscrito, numeroRevisor: aberto.numeroRevisor, convite }
}

// Para escrever: rodada aberta e parecer ainda em rascunho.
async function abrirParaEscrever(trx: Transacao, usuario: Usuario, id: string) {
  const aberto = await abrirComoRevisor(trx, usuario, id, true)
  if (aberto.convite.decisao !== null) throw naoMuda()
  const parecer = await trx.selectFrom('pareceres').select(['id', 'situacao']).where('convite_id', '=', aberto.convite.id).executeTakeFirst()
  if (parecer?.situacao === 'entregue') throw naoMuda()
  return { ...aberto, parecerId: parecer?.id ?? (await criarParecer(trx, aberto.convite.id)) }
}

async function criarParecer(trx: Transacao, conviteId: string) {
  const novo = await trx.insertInto('pareceres').values({ convite_id: conviteId }).returning('id').executeTakeFirstOrThrow()
  return novo.id
}

export async function pontosDe(banco: Leitor, parecerIds: string[]): Promise<(Ponto & { parecerId: string })[]> {
  if (parecerIds.length === 0) return []
  const linhas = await banco
    .selectFrom('pontos as p')
    .innerJoin('versoes as v', 'v.id', 'p.versao_id')
    .select(['p.parecer_id', 'p.numero_revisor', 'p.numero', 'p.tipo', 'p.secao', 'p.trecho_texto', 'p.texto', 'v.numero as versao'])
    .where('p.parecer_id', 'in', parecerIds)
    .orderBy('p.numero_revisor')
    .orderBy('p.numero')
    .execute()
  return linhas.map((p) => ({
    parecerId: p.parecer_id,
    rotulo: rotuloPonto(p.numero_revisor, p.numero),
    numeroRevisor: p.numero_revisor,
    numero: p.numero,
    // O banco só aceita os tipos da lista (CHECK da migração 0005).
    tipo: p.tipo as Ponto['tipo'],
    secao: p.secao ?? '',
    trecho: p.trecho_texto ?? '',
    texto: p.texto,
    versao: p.versao,
  }))
}

const semParecer = (pontos: Ponto[]) => pontos.map(({ parecerId: _, ...p }: Ponto & { parecerId?: string }) => p)

type LinhaParecer = { id: string; resumo_trabalho: string | null; pontos_maiores: string | null; pontos_menores: string | null; pontos_fortes: string | null; recomendacao: string | null; situacao: string; entregue_em: Date | null; updated_at: Date }

function camposDoParecer(p: LinhaParecer | undefined) {
  if (!p) return { resumoTrabalho: null, pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: null, situacao: 'rascunho' as const, entregueEm: null, salvoEm: null }
  return {
    resumoTrabalho: p.resumo_trabalho,
    pontosMaiores: p.pontos_maiores,
    pontosMenores: p.pontos_menores,
    pontosFortes: p.pontos_fortes,
    // O banco só aceita as recomendações da lista (CHECK da migração 0005).
    recomendacao: p.recomendacao as MeuParecer['recomendacao'],
    situacao: p.situacao === 'entregue' ? ('entregue' as const) : ('rascunho' as const),
    entregueEm: p.entregue_em?.toISOString() ?? null,
    salvoEm: p.updated_at.toISOString(),
  }
}

export async function lerParecer(banco: Banco, usuario: Usuario, id: string): Promise<MeuParecerConferido> {
  const { manuscrito: m, numeroRevisor, convite } = await abrirComoRevisor(banco, usuario, id)
  const parecer = await banco.selectFrom('pareceres').selectAll().where('convite_id', '=', convite.id).executeTakeFirst()
  const nota = parecer ? await banco.selectFrom('notas_editor').select('texto').where('parecer_id', '=', parecer.id).executeTakeFirst() : undefined
  return {
    ...camposDoParecer(parecer),
    notaEditor: nota?.texto ?? null,
    numeroRevisor,
    versao: convite.versao,
    prazoParecerEm: convite.prazo_parecer_em?.toISOString() ?? null,
    manuscrito: { id: m.id, titulo: m.titulo },
    pontos: semParecer(parecer ? await pontosDe(banco, [parecer.id]) : []),
    conferencia: await conferenciaDe(banco, { manuscritoId: m.id, rodada: convite.rodada, secoes: convite.secoes, numeroRevisor, parecerId: parecer?.id ?? null }),
    // O que a revista pede para verificar em cada seção (RF-026); vazio quando não há roteiro.
    roteiro: await lerRoteiro(banco, m.revista_id),
  }
}

export async function salvarParecer(trx: Transacao, usuario: Usuario, id: string, dados: z.output<typeof pedidoParecer>) {
  const { parecerId } = await abrirParaEscrever(trx, usuario, id)
  await trx
    .updateTable('pareceres')
    .set({
      resumo_trabalho: dados.resumoTrabalho,
      pontos_maiores: dados.pontosMaiores,
      pontos_menores: dados.pontosMenores,
      pontos_fortes: dados.pontosFortes,
      recomendacao: dados.recomendacao,
      updated_at: new Date(),
    })
    .where('id', '=', parecerId)
    .execute()
  if (dados.notaEditor === null) {
    await trx.deleteFrom('notas_editor').where('parecer_id', '=', parecerId).execute()
    return
  }
  await trx
    .insertInto('notas_editor')
    .values({ parecer_id: parecerId, texto: dados.notaEditor })
    .onConflict((oc) => oc.column('parecer_id').doUpdateSet({ texto: dados.notaEditor ?? '', updated_at: new Date() }))
    .execute()
}

const secoesDe = (json: unknown): Secao[] => (Array.isArray(json) ? (json as Secao[]) : [])

export async function criarPonto(trx: Transacao, usuario: Usuario, id: string, dados: z.output<typeof pedidoPonto>): Promise<Ponto> {
  const { numeroRevisor, convite, parecerId } = await abrirParaEscrever(trx, usuario, id)
  const secao = secoesDe(convite.secoes).find((s) => s.chave === dados.secao)
  const inicio = secao ? secao.texto.indexOf(dados.trecho) : -1
  if (!secao || inicio < 0) {
    const titulo = secao?.titulo ?? dados.secao
    throw new ErroApi('entrada_invalida', [{ campo: 'trecho', mensagem: `O trecho não foi encontrado na seção ${titulo}.` }])
  }
  const { max } = await trx
    .selectFrom('pontos')
    .select((eb) => eb.fn.max('numero').as('max'))
    .where('manuscrito_id', '=', id)
    .where('numero_revisor', '=', numeroRevisor)
    .executeTakeFirstOrThrow()
  const numero = (max ?? 0) + 1
  await trx
    .insertInto('pontos')
    .values({
      parecer_id: parecerId,
      manuscrito_id: id,
      versao_id: convite.versao_id,
      numero_revisor: numeroRevisor,
      numero,
      tipo: dados.tipo,
      secao: dados.secao,
      trecho_inicio: inicio,
      trecho_fim: inicio + dados.trecho.length,
      trecho_texto: dados.trecho,
      texto: dados.texto,
    })
    .execute()
  await trx.updateTable('pareceres').set({ updated_at: new Date() }).where('id', '=', parecerId).execute()
  return { rotulo: rotuloPonto(numeroRevisor, numero), numeroRevisor, numero, tipo: dados.tipo, secao: dados.secao, trecho: dados.trecho, texto: dados.texto, versao: convite.versao }
}

// Enquanto o parecer é rascunho o revisor pode tirar um ponto; os números dos outros não mudam.
export async function removerPonto(trx: Transacao, usuario: Usuario, id: string, numero: number) {
  const { parecerId } = await abrirParaEscrever(trx, usuario, id)
  const removido = await trx.deleteFrom('pontos').where('parecer_id', '=', parecerId).where('numero', '=', numero).returning('id').executeTakeFirst()
  if (!removido) throw new ErroApi('sem_acesso')
}

function conferirEntrega(p: { recomendacao: string | null; resumo_trabalho: string | null }) {
  const faltas = []
  if (!p.recomendacao) faltas.push({ campo: 'recomendacao', mensagem: 'Escolha uma recomendação para entregar o parecer.' })
  if (!p.resumo_trabalho) faltas.push({ campo: 'resumoTrabalho', mensagem: 'Escreva o resumo do trabalho.' })
  if (faltas.length > 0) throw new ErroApi('entrada_invalida', faltas)
}

// Marca de atendimento de um ponto do revisor na rodada anterior; muda à vontade até a entrega (o banco não trava
// esta tabela, então a trava é a de abrirParaEscrever).
export async function marcarAtendimento(trx: Transacao, usuario: Usuario, id: string, { numero, marca }: { numero: number; marca: Marca }) {
  const { numeroRevisor, convite, parecerId } = await abrirParaEscrever(trx, usuario, id)
  const pontos = await pontosParaConferir(trx, { manuscritoId: id, rodada: convite.rodada, numeroRevisor })
  const ponto = pontos.find((p) => p.ponto.numero === numero)
  if (!ponto) throw new ErroApi('sem_acesso')
  await trx
    .insertInto('atendimentos_ponto')
    .values({ ponto_id: ponto.id, parecer_id: parecerId, marca })
    .onConflict((oc) => oc.columns(['ponto_id', 'parecer_id']).doUpdateSet({ marca, updated_at: new Date() }))
    .execute()
  await trx.updateTable('pareceres').set({ updated_at: new Date() }).where('id', '=', parecerId).execute()
}

// Na nova rodada, todo ponto da rodada anterior precisa de marca antes da entrega (FL-013). Devolve se havia o que conferir.
type Aberto = Awaited<ReturnType<typeof abrirParaEscrever>>

async function conferirMarcas(trx: Transacao, { manuscrito, convite, numeroRevisor, parecerId }: Aberto) {
  const pontos = await pontosParaConferir(trx, { manuscritoId: manuscrito.id, rodada: convite.rodada, numeroRevisor })
  if (pontos.length === 0) return false
  const marcados = await trx.selectFrom('atendimentos_ponto').select('ponto_id').where('parecer_id', '=', parecerId).execute()
  const faltam = pontos.filter((p) => !marcados.some((m) => m.ponto_id === p.id)).length
  if (faltam > 0) throw new ErroApi('entrada_invalida', [{ campo: 'atendimentos', mensagem: textoFaltamMarcas(faltam) }])
  return true
}

export async function entregar(trx: Transacao, usuario: Usuario, id: string) {
  const aberto = await abrirParaEscrever(trx, usuario, id)
  const { manuscrito: m, numeroRevisor, convite, parecerId } = aberto
  const parecer = await trx.selectFrom('pareceres').select(['recomendacao', 'resumo_trabalho']).where('id', '=', parecerId).executeTakeFirstOrThrow()
  conferirEntrega(parecer)
  const conferiu = await conferirMarcas(trx, aberto)
  const agora = new Date()
  await trx.updateTable('pareceres').set({ situacao: 'entregue', entregue_em: agora }).where('id', '=', parecerId).execute()
  const noPrazo = convite.prazo_parecer_em === null || agora <= convite.prazo_parecer_em
  await contar(trx, { tipo: 'parecer_entregue', revistaId: m.revista_id, detalhe: noPrazo ? 'no_prazo' : 'atrasado' }, agora)
  const base = { papel: 'revisor' as const, ator: usuario.id, visivelPara: ['autor', 'editor', 'revisor'] as ('autor' | 'editor' | 'revisor')[], numeroRevisor, rodada: convite.rodada, versao: convite.versao }
  if (conferiu) await registrarEvento(trx, m.id, { ...base, tipo: 'nova_versao_conferida' })
  await registrarEvento(trx, m.id, { ...base, tipo: 'parecer_entregue' })
  await avisarEditores(trx, m, 'parecer_entregue', `O Revisor ${numeroRevisor} entregou o parecer de '${resumir(m.titulo)}'.`)
  await conferirTodosEntregues(trx, m as LinhaManuscrito, convite.rodada_id)
}
