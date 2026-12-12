// Trocar os editores de uma revista (RF-034). Quem sai com manuscritos em andamento só sai depois que o admin
// indica quem assume; os manuscritos passam para essa pessoa e os dois recebem aviso.
import type { z } from 'zod'
import type { pedidoEditores } from '@poc/compartilhado/revistas.ts'
import { avisar, avisarComLink } from '../autenticacao/contas.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { EM_ANDAMENTO } from './consultas.ts'

type Pedido = z.output<typeof pedidoEditores>
type Campo = { campo: string; mensagem: string }
interface RevistaAlvo {
  id: string
  sigla: string
  nome: string
}
interface Passagem {
  sai: string
  assume: string
  manuscritos: string[]
}

async function nomes(trx: Transacao, ids: string[]) {
  if (ids.length === 0) return new Map<string, string>()
  const linhas = await trx.selectFrom('usuarios').select(['id', 'nome']).where('id', 'in', ids).where('papel', 'in', ['membro', 'admin']).execute()
  return new Map(linhas.map((l) => [l.id, l.nome ?? '']))
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

async function manuscritosDoEditor(trx: Transacao, revistaId: string, editorId: string) {
  const linhas = await trx
    .selectFrom('acesso as a')
    .innerJoin('manuscritos as m', 'm.id', 'a.manuscrito_id')
    .select('m.id')
    .where('a.usuario_id', '=', editorId)
    .where('a.papel', '=', 'editor')
    .where('a.revogado_em', 'is', null)
    .where('m.revista_id', '=', revistaId)
    .where('m.etapa', 'in', EM_ANDAMENTO)
    .where('m.deleted_at', 'is', null)
    .execute()
  return linhas.map((l) => l.id)
}

async function eAutorDeAlgum(trx: Transacao, usuarioId: string, manuscritos: string[]) {
  const linha = await trx
    .selectFrom('acesso')
    .select('manuscrito_id')
    .where('usuario_id', '=', usuarioId)
    .where('papel', '=', 'autor')
    .where('revogado_em', 'is', null)
    .where('manuscrito_id', 'in', manuscritos)
    .executeTakeFirst()
  return linha !== undefined
}

interface Contexto {
  revistaId: string
  novos: string[]
  substitutos: Pedido['substitutos']
  nomes: Map<string, string>
}

async function planejarSaida(trx: Transacao, ctx: Contexto, sai: string): Promise<Passagem | Campo | null> {
  const manuscritos = await manuscritosDoEditor(trx, ctx.revistaId, sai)
  if (manuscritos.length === 0) return null
  const campo = `substitutos.${sai}`
  const assume = ctx.substitutos.find((s) => s.sai === sai)?.assume
  if (!assume || assume === sai || !ctx.novos.includes(assume)) {
    const quantos = plural(manuscritos.length, 'manuscrito', 'manuscritos')
    return { campo, mensagem: `${ctx.nomes.get(sai) ?? 'Esta pessoa'} cuida de ${quantos} em andamento. Indique quem assume antes de remover.` }
  }
  if (await eAutorDeAlgum(trx, assume, manuscritos)) {
    return { campo, mensagem: `${ctx.nomes.get(assume) ?? 'Esta pessoa'} é autor de um desses manuscritos e não pode assumir. Escolha outra pessoa.` }
  }
  return { sai, assume, manuscritos }
}

interface Troca {
  revista: RevistaAlvo
  adminId: string
  nomesPorId: Map<string, string>
}

async function passarManuscritos(trx: Transacao, troca: Troca, passagem: Passagem) {
  const { revista, adminId, nomesPorId } = troca
  await trx
    .updateTable('acesso')
    .set({ revogado_em: new Date() })
    .where('usuario_id', '=', passagem.sai)
    .where('papel', '=', 'editor')
    .where('revogado_em', 'is', null)
    .where('manuscrito_id', 'in', passagem.manuscritos)
    .execute()
  await trx
    .insertInto('acesso')
    .values(passagem.manuscritos.map((m) => ({ manuscrito_id: m, usuario_id: passagem.assume, papel: 'editor', concedido_por: adminId })))
    .onConflict((oc) => oc.columns(['manuscrito_id', 'usuario_id', 'papel']).doUpdateSet({ revogado_em: null, concedido_por: adminId }))
    .execute()
  const quantos = plural(passagem.manuscritos.length, 'manuscrito', 'manuscritos')
  const deQuem = nomesPorId.get(passagem.sai) ?? 'outro editor'
  await avisarComLink(trx, passagem.assume, {
    tipo: 'manuscritos_assumidos',
    texto: `Você assumiu ${quantos} da revista ${revista.nome}, que estavam com ${deQuem}.`,
    link: `/r/${revista.sigla}`,
  })
}

// Confere que todos os editores escolhidos são membros e que cada saída com manuscritos tem quem assuma.
async function planejar(trx: Transacao, revistaId: string, pedido: Pedido, atuais: string[]) {
  const novos = [...new Set(pedido.editores)]
  const nomesPorId = await nomes(trx, [...new Set([...novos, ...atuais])])
  if (novos.some((id) => !nomesPorId.has(id))) {
    throw new ErroApi('entrada_invalida', [{ campo: 'editores', mensagem: 'Escolha só pessoas que são membros do app.' }])
  }
  const ctx: Contexto = { revistaId, novos, substitutos: pedido.substitutos, nomes: nomesPorId }
  const saem = atuais.filter((id) => !novos.includes(id))
  const planos = await Promise.all(saem.map((sai) => planejarSaida(trx, ctx, sai)))
  const erros = planos.filter((p): p is Campo => p !== null && 'campo' in p)
  if (erros.length > 0) throw new ErroApi('conflito', erros)
  const passagens = planos.filter((p): p is Passagem => p !== null && 'sai' in p)
  return { novos, saem, entram: novos.filter((id) => !atuais.includes(id)), passagens, nomesPorId }
}

export async function gravarEditores(trx: Transacao, revista: RevistaAlvo, pedido: Pedido, adminId: string) {
  const atuais = (await trx.selectFrom('editores_revista').select('usuario_id').where('revista_id', '=', revista.id).execute()).map((l) => l.usuario_id)
  const plano = await planejar(trx, revista.id, pedido, atuais)
  for (const passagem of plano.passagens) await passarManuscritos(trx, { revista, adminId, nomesPorId: plano.nomesPorId }, passagem)
  if (plano.saem.length > 0) {
    await trx.deleteFrom('editores_revista').where('revista_id', '=', revista.id).where('usuario_id', 'in', plano.saem).execute()
  }
  if (plano.entram.length > 0) {
    await trx.insertInto('editores_revista').values(plano.entram.map((u) => ({ revista_id: revista.id, usuario_id: u, adicionado_por: adminId }))).execute()
  }
  const link = `/r/${revista.sigla}`
  for (const u of plano.entram) {
    const texto = `Você agora é editor da revista ${revista.nome}. Editores usam o app com o segundo fator ligado.`
    await avisarComLink(trx, u, { tipo: 'editor_adicionado', texto, link })
  }
  for (const u of plano.saem) await avisar(trx, u, 'editor_removido', `Você deixou de ser editor da revista ${revista.nome}.`)
}
