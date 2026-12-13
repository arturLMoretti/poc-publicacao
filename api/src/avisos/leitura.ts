// O sino de cada pessoa (RF-017): só o destinatário lê os próprios avisos e os marca como lidos.
import type { z } from 'zod'
import { type Aviso, type ListaAvisos, MAX_AVISOS, type marcarLidos } from '@poc/compartilhado/avisos.ts'
import type { Banco, Transacao } from '../banco.ts'

async function contarNaoLidos(banco: Banco | Transacao, usuarioId: string) {
  const { n } = await banco
    .selectFrom('avisos')
    .select((eb) => eb.fn.countAll<string>().as('n'))
    .where('usuario_id', '=', usuarioId)
    .where('lido_em', 'is', null)
    .executeTakeFirstOrThrow()
  return Number(n)
}

export async function lerNaoLidos(banco: Banco, usuarioId: string) {
  return { naoLidos: await contarNaoLidos(banco, usuarioId) }
}

// Os mais novos primeiro; a lista mostra até MAX_AVISOS.
export async function lerAvisos(banco: Banco, usuarioId: string): Promise<ListaAvisos> {
  const linhas = await banco
    .selectFrom('avisos')
    .select(['id', 'tipo', 'texto', 'link', 'lido_em', 'created_at'])
    .where('usuario_id', '=', usuarioId)
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(MAX_AVISOS)
    .execute()
  const avisos: Aviso[] = linhas.map((l) => ({ id: l.id, tipo: l.tipo, texto: l.texto, link: l.link, lido: l.lido_em !== null, criadoEm: l.created_at.toISOString() }))
  return { avisos, naoLidos: await contarNaoLidos(banco, usuarioId) }
}

// Aviso de outra pessoa na lista não muda nada e não dá erro: a resposta não diz se o id existe.
export async function marcarComoLidos(trx: Transacao, usuarioId: string, pedido: z.infer<typeof marcarLidos>) {
  let consulta = trx.updateTable('avisos').set({ lido_em: new Date() }).where('usuario_id', '=', usuarioId).where('lido_em', 'is', null)
  if ('ids' in pedido) consulta = consulta.where('id', 'in', pedido.ids)
  await consulta.execute()
}
