// Pedido de retirada (RF-033; FL-005, FL-010). Quatro passos fixos: (1) um autor pede, com motivo; (2) os coautores
// membros têm 15 dias para se manifestar; (3) o editor da revista que não é autor decide em até 30 dias do pedido;
// (4) se aceito, a função aplicar_retirada apaga o texto e a página fica com os metadados e o aviso. Cada passo entra
// como evento na linha do tempo. O registro nunca é apagado nem reaproveitado.
import { sql } from 'kysely'
import type { z } from 'zod'
import { frase } from '@poc/compartilhado/correcao.ts'
import { caminhoDoRegistro, dataCurta, type situacaoPublicacao } from '@poc/compartilhado/publicacoes.ts'
import {
  aguardandoCoautores,
  avisoAosCoautores,
  avisoDeAtraso,
  avisoDeRecusa,
  CONFIRME_AVISO,
  type entradaDecisaoRetirada,
  type EstadoRetirada,
  PEDIDO_JA_ABERTO,
  type PedidoRetirada,
} from '@poc/compartilhado/retirada.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { travarManuscrito } from '../manuscritos/acesso.ts'
import { autoresDe, avisarEditores, registrarEvento, resumir } from '../revisao/comum.ts'
import { abrirPublicacaoAutorOuEditor, abrirPublicacaoComo, conflito, type LinhaPublicacao, sufixoDaRetirada } from './acesso.ts'
import { contar } from '../metricas/contar.ts'

type DecisaoRetirada = z.infer<typeof entradaDecisaoRetirada>
const JA_DECIDIDO = 'Este pedido já foi decidido.'
const visivel: ('autor' | 'editor')[] = ['autor', 'editor']
const linkDoPedido = (manuscritoId: string) => `/m/${manuscritoId}/retirada`
// Coautor que excluiu a conta fica sem nome na conta (decisão 5 do esquema).
const SEM_NOME = 'Autor que excluiu a conta'

const consultaPedidos = (trx: Transacao) =>
  trx.selectFrom('retiradas as rt').innerJoin('usuarios as u', 'u.id', 'rt.pedido_por').selectAll('rt').select('u.nome as quem_pediu')

type LinhaRetirada = Awaited<ReturnType<ReturnType<typeof consultaPedidos>['executeTakeFirstOrThrow']>>

const ultimoPedido = (trx: Transacao, publicacaoId: string) =>
  consultaPedidos(trx).where('rt.publicacao_id', '=', publicacaoId).orderBy('rt.created_at', 'desc').orderBy('rt.id', 'desc').limit(1).forUpdate('rt').executeTakeFirst()

const emAndamento = (r: { situacao: string } | undefined) => r?.situacao === 'aberto' || r?.situacao === 'pronto_para_decisao'

// Coautores membros: os autores com conta, menos quem pediu.
async function coautoresMembros(trx: Transacao, manuscritoId: string, quemPediu: string) {
  return (await autoresDe(trx, manuscritoId)).filter((u) => u !== quemPediu)
}

async function contarSemConta(trx: Transacao, manuscritoId: string) {
  const { n } = await trx
    .selectFrom('autores_manuscrito')
    .select((eb) => eb.fn.countAll<string>().as('n'))
    .where('manuscrito_id', '=', manuscritoId)
    .where('usuario_id', 'is', null)
    .executeTakeFirstOrThrow()
  return Number(n)
}

async function manifestacoesDe(trx: Transacao, retiradaId: string) {
  return trx
    .selectFrom('manifestacoes_retirada as mr')
    .innerJoin('usuarios as u', 'u.id', 'mr.coautor_id')
    .select(['mr.coautor_id', 'u.nome', 'mr.texto', 'mr.created_at'])
    .where('mr.retirada_id', '=', retiradaId)
    .orderBy('mr.created_at')
    .execute()
}

// Passo 2 termina: todos os coautores membros falaram ou os 15 dias passaram. O pedido fica pronto para o editor.
async function marcarPronto(trx: Transacao, r: LinhaRetirada, manuscritoId: string, titulo: string) {
  await trx.updateTable('retiradas').set({ situacao: 'pronto_para_decisao' }).where('id', '=', r.id).execute()
  await registrarEvento(trx, manuscritoId, { tipo: 'retirada_pronta_para_decisao', papel: 'sistema', ator: null, visivelPara: visivel, publicacaoId: r.publicacao_id })
  const m = await travarManuscrito(trx, manuscritoId)
  await avisarEditores(trx, m, 'retirada_pronta_para_decisao', `O pedido de retirada de "${resumir(titulo)}" está pronto para decisão.`)
  r.situacao = 'pronto_para_decisao'
}

// Os 15 dias contam também sem a rotina diária: quem abre ou decide o pedido já vê o passo seguinte.
async function conferirPrazoManifestacao(trx: Transacao, r: LinhaRetirada, p: LinhaPublicacao) {
  if (r.situacao !== 'aberto') return
  const { rows } = await sql<{ vencido: boolean }>`SELECT ${r.prazo_manifestacao_em}::timestamptz <= now() AS vencido`.execute(trx)
  if (rows[0]?.vencido) await marcarPronto(trx, r, p.manuscrito_id, p.titulo)
}

// Passo 1: o pedido. Sem coautores membros, já nasce pronto para decisão.
export async function pedirRetirada(trx: Transacao, usuario: Usuario, sufixo: string, e: { motivo: string; avisouCoautoresSemConta: boolean }) {
  const { p } = await abrirPublicacaoComo(trx, usuario, sufixo, 'autor')
  if (p.situacao === 'retirada') throw conflito('publicacao', 'Esta publicação já foi retirada.')
  if (emAndamento(await ultimoPedido(trx, p.id))) throw conflito('retirada', PEDIDO_JA_ABERTO)
  const semConta = await contarSemConta(trx, p.manuscrito_id)
  if (semConta > 0 && !e.avisouCoautoresSemConta) throw new ErroApi('entrada_invalida', [{ campo: 'avisouCoautoresSemConta', mensagem: CONFIRME_AVISO }])

  const coautores = await coautoresMembros(trx, p.manuscrito_id, usuario.id)
  const r = await trx
    .insertInto('retiradas')
    .values({ publicacao_id: p.id, pedido_por: usuario.id, motivo: e.motivo, avisou_coautores_nao_membros: semConta > 0 && e.avisouCoautoresSemConta })
    .returning(['id', 'prazo_manifestacao_em'])
    .executeTakeFirstOrThrow()
  await registrarEvento(trx, p.manuscrito_id, { tipo: 'retirada_pedida', papel: 'autor', ator: usuario.id, visivelPara: visivel, motivo: e.motivo, publicacaoId: p.id })
  await contar(trx, { tipo: 'retirada_pedida', revistaId: p.revista_id, registroId: p.registro_id })
  const titulo = resumir(p.titulo)
  for (const coautor of coautores) {
    await avisarComLink(trx, coautor, {
      tipo: 'retirada_pedida',
      texto: avisoAosCoautores(usuario.nome, titulo, r.prazo_manifestacao_em.toISOString()),
      link: linkDoPedido(p.manuscrito_id),
      manuscrito_id: p.manuscrito_id,
      publicacao_id: p.id,
    })
  }
  const m = await travarManuscrito(trx, p.manuscrito_id)
  await avisarEditores(trx, m, 'retirada_pedida', `${usuario.nome} pediu a retirada de "${titulo}".`)
  if (coautores.length === 0) {
    const pedido = await consultaPedidos(trx).where('rt.id', '=', r.id).executeTakeFirstOrThrow()
    await marcarPronto(trx, pedido, p.manuscrito_id, p.titulo)
  }
}

// Passo 2: um coautor membro se manifesta, uma vez, dentro dos 15 dias.
export async function manifestar(trx: Transacao, usuario: Usuario, retiradaId: string, texto: string) {
  const { p } = await abrirPublicacaoComo(trx, usuario, await sufixoDaRetirada(trx, retiradaId), 'autor')
  const r = await consultaPedidos(trx).where('rt.id', '=', retiradaId).forUpdate('rt').executeTakeFirstOrThrow()
  if (r.pedido_por === usuario.id) throw conflito('retirada', 'Quem pediu a retirada não se manifesta sobre o próprio pedido.')
  if ((await manifestacoesDe(trx, r.id)).some((m) => m.coautor_id === usuario.id)) throw conflito('retirada', 'Você já se manifestou sobre este pedido.')
  await conferirPrazoManifestacao(trx, r, p)
  if (r.situacao === 'aceito' || r.situacao === 'recusado') throw conflito('retirada', JA_DECIDIDO)
  if (r.situacao !== 'aberto') throw conflito('retirada', `O prazo para se manifestar terminou em ${dataCurta(r.prazo_manifestacao_em.toISOString())}.`)

  await trx.insertInto('manifestacoes_retirada').values({ retirada_id: r.id, coautor_id: usuario.id, texto }).execute()
  // O texto vai só para o editor; o evento diz apenas que houve manifestação.
  await registrarEvento(trx, p.manuscrito_id, { tipo: 'retirada_manifestacao', papel: 'autor', ator: usuario.id, visivelPara: visivel, publicacaoId: p.id })
  const faltam = (await coautoresMembros(trx, p.manuscrito_id, r.pedido_por)).length - (await manifestacoesDe(trx, r.id)).length
  if (faltam <= 0) await marcarPronto(trx, r, p.manuscrito_id, p.titulo)
}

// Passo 3 e 4: o editor aceita (o texto sai do ar) ou recusa com motivo.
export async function decidirRetirada(trx: Transacao, usuario: Usuario, retiradaId: string, d: DecisaoRetirada) {
  const { p } = await abrirPublicacaoComo(trx, usuario, await sufixoDaRetirada(trx, retiradaId), 'editor')
  const r = await consultaPedidos(trx).where('rt.id', '=', retiradaId).forUpdate('rt').executeTakeFirstOrThrow()
  await conferirPrazoManifestacao(trx, r, p)
  if (r.situacao === 'aceito' || r.situacao === 'recusado') throw conflito('retirada', JA_DECIDIDO)
  if (r.situacao === 'aberto') throw conflito('retirada', aguardandoCoautores(r.prazo_manifestacao_em.toISOString()))

  const titulo = resumir(p.titulo)
  if (d.decisao === 'aceitar') {
    // Sem motivo do editor: o aviso público mostra o motivo de quem pediu (RF-033, passo 4).
    await trx.updateTable('retiradas').set({ situacao: 'aceito', decidido_por: usuario.id, decidido_em: sql`now()` }).where('id', '=', r.id).execute()
    await sql`SELECT aplicar_retirada(${r.id})`.execute(trx)
    await registrarEvento(trx, p.manuscrito_id, { tipo: 'retirada_aceita', papel: 'editor', ator: usuario.id, visivelPara: visivel, publicacaoId: p.id })
    await contar(trx, { tipo: 'retirada_decidida', revistaId: p.revista_id, registroId: p.registro_id, detalhe: 'aceita' })
    await avisarAutores(trx, p, 'retirada_aceita', `A retirada de "${titulo}" foi aceita. O texto completo saiu do ar e a página do registro mostra o aviso.`)
    return
  }
  await trx
    .updateTable('retiradas')
    .set({ situacao: 'recusado', decidido_por: usuario.id, decidido_em: sql`now()`, motivo_decisao: d.motivo })
    .where('id', '=', r.id)
    .execute()
  await registrarEvento(trx, p.manuscrito_id, { tipo: 'retirada_recusada', papel: 'editor', ator: usuario.id, visivelPara: visivel, motivo: d.motivo, publicacaoId: p.id })
  await contar(trx, { tipo: 'retirada_decidida', revistaId: p.revista_id, registroId: p.registro_id, detalhe: 'recusada' })
  await avisarAutores(trx, p, 'retirada_recusada', avisoDeRecusa(titulo, frase(d.motivo)))
}

async function avisarAutores(trx: Transacao, p: LinhaPublicacao, tipo: string, texto: string) {
  for (const autor of await autoresDe(trx, p.manuscrito_id)) {
    await avisarComLink(trx, autor, { tipo, texto, link: linkDoPedido(p.manuscrito_id), manuscrito_id: p.manuscrito_id, publicacao_id: p.id })
  }
}

function paraPedido(r: LinhaRetirada): PedidoRetirada {
  return {
    id: r.id,
    // O banco só aceita as situações da lista (CHECK da migração 0006).
    situacao: r.situacao as PedidoRetirada['situacao'],
    quemPediu: r.quem_pediu ?? SEM_NOME,
    pedidoEm: r.created_at.toISOString(),
    motivo: r.motivo,
    avisouCoautoresSemConta: r.avisou_coautores_nao_membros,
    prazoManifestacao: r.prazo_manifestacao_em.toISOString(),
    prazoDecisao: r.prazo_decisao_em.toISOString(),
    decididoEm: r.decidido_em?.toISOString() ?? null,
    motivoDecisao: r.motivo_decisao,
  }
}

// O que muda conforme quem abre a tela: se pediu, se ainda pode se manifestar e o que o editor vê.
type Manifestacoes = Awaited<ReturnType<typeof manifestacoesDe>>
function visaoDe(usuario: Usuario, papel: 'autor' | 'editor', r: LinhaRetirada | undefined, manifestacoes: Manifestacoes) {
  const minha = manifestacoes.find((m) => m.coautor_id === usuario.id)
  const souQuemPediu = r?.pedido_por === usuario.id
  return {
    souQuemPediu,
    possoManifestar: papel === 'autor' && r?.situacao === 'aberto' && !souQuemPediu && !minha,
    minhaManifestacao: minha?.texto ?? null,
    manifestacoes: papel === 'editor' ? manifestacoes.map((m) => ({ nome: m.nome ?? SEM_NOME, texto: m.texto, em: m.created_at.toISOString() })) : null,
  }
}

// O pedido mais recente, como a tela de cada papel mostra. O autor não vê as manifestações dos outros coautores.
export async function lerRetirada(trx: Transacao, usuario: Usuario, sufixo: string): Promise<EstadoRetirada> {
  const { p, papel } = await abrirPublicacaoAutorOuEditor(trx, usuario, sufixo)
  const r = await ultimoPedido(trx, p.id)
  if (r) await conferirPrazoManifestacao(trx, r, p)
  const manifestacoes = r ? await manifestacoesDe(trx, r.id) : []
  // Coautores que se manifestam: os do pedido em andamento ou, antes dele, os que o autor que abre a tela avisaria.
  const quemPede = r?.pedido_por ?? (papel === 'autor' ? usuario.id : null)
  return {
    papel,
    sufixo,
    titulo: p.titulo,
    situacaoPublicacao: p.situacao as z.infer<typeof situacaoPublicacao>,
    coautoresMembros: (await autoresDe(trx, p.manuscrito_id)).filter((u) => u !== quemPede).length,
    coautoresSemConta: await contarSemConta(trx, p.manuscrito_id),
    pedido: r ? paraPedido(r) : null,
    ...visaoDe(usuario, papel, r, manifestacoes),
  }
}

// Rotina diária (rotina/diaria.ts): fecha os 15 dias de manifestação e avisa o autor e os admins quando o pedido
// passa de 30 dias sem decisão. Cada pedido é avisado uma vez só (aviso_atraso_em).
export async function atualizarRetiradas(trx: Transacao) {
  const vencidas = await consultaPedidos(trx).where('rt.situacao', '=', 'aberto').where('rt.prazo_manifestacao_em', '<=', sql<Date>`now()`).execute()
  for (const r of vencidas) {
    const p = await dadosDaPublicacao(trx, r.publicacao_id)
    await marcarPronto(trx, r, p.manuscrito_id, p.titulo)
  }
  const atrasadas = await consultaPedidos(trx)
    .where('rt.situacao', 'in', ['aberto', 'pronto_para_decisao'])
    .where('rt.prazo_decisao_em', '<=', sql<Date>`now()`)
    .where('rt.aviso_atraso_em', 'is', null)
    .execute()
  const admins = await trx.selectFrom('usuarios').select('id').where('papel', '=', 'admin').where('deleted_at', 'is', null).execute()
  for (const r of atrasadas) {
    const p = await dadosDaPublicacao(trx, r.publicacao_id)
    await trx.updateTable('retiradas').set({ aviso_atraso_em: sql`now()` }).where('id', '=', r.id).execute()
    await registrarEvento(trx, p.manuscrito_id, { tipo: 'retirada_prazo_vencido', papel: 'sistema', ator: null, visivelPara: visivel, publicacaoId: r.publicacao_id })
    const aviso = { tipo: 'retirada_prazo_vencido', texto: avisoDeAtraso(resumir(p.titulo)), manuscrito_id: p.manuscrito_id, publicacao_id: r.publicacao_id }
    await avisarComLink(trx, r.pedido_por, { ...aviso, link: linkDoPedido(p.manuscrito_id) })
    // O admin não abre o manuscrito (sigilo da revisão); o link é a página pública do registro.
    for (const admin of admins) await avisarComLink(trx, admin.id, { ...aviso, link: caminhoDoRegistro(p.sufixo ?? '') })
  }
  return { prontos: vencidas.length, atrasados: atrasadas.length }
}

async function dadosDaPublicacao(trx: Transacao, publicacaoId: string) {
  return trx
    .selectFrom('publicacoes as p')
    .innerJoin('registros as r', 'r.id', 'p.registro_id')
    .innerJoin('versoes_publicadas as vp', (j) => j.onRef('vp.publicacao_id', '=', 'p.id').onRef('vp.numero', '=', 'p.versao_publicada_atual'))
    .select(['p.manuscrito_id', 'vp.titulo', 'r.sufixo'])
    .where('p.id', '=', publicacaoId)
    .executeTakeFirstOrThrow()
}
