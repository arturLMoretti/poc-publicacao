// Revisores e autores convidados de uma revista, cuidados pelos editores dela (RF-034, FL-014).
// Quando um revisor sai, os convites dele que ainda não viraram parecer entregue são cancelados.
import type { z } from 'zod'
import type { MembroRevista, pedidoMembroRevista } from '@poc/compartilhado/revistas.ts'
import { avisar, avisarComLink } from '../autenticacao/contas.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import type { RevistaTravada } from './consultas.ts'

type Papel = MembroRevista['papel']

export async function listarMembros(banco: Banco, revistaId: string): Promise<MembroRevista[]> {
  const linhas = await banco
    .selectFrom('membros_revista as m')
    .innerJoin('usuarios as u', 'u.id', 'm.usuario_id')
    .select(['m.usuario_id', 'm.papel', 'm.created_at', 'u.nome', 'u.email'])
    .where('m.revista_id', '=', revistaId)
    .orderBy('u.nome')
    .execute()
  return linhas.map((l) => ({
    usuarioId: l.usuario_id,
    nome: l.nome ?? '',
    email: l.email ?? '',
    papel: l.papel === 'autor' ? 'autor' : 'revisor',
    adicionadoEm: l.created_at.toISOString(),
  }))
}

const descricaoPapel = (papel: Papel) => (papel === 'revisor' ? 'revisor' : 'autor convidado')

export async function adicionarMembro(trx: Transacao, revista: RevistaTravada, pedido: z.output<typeof pedidoMembroRevista>, editorId: string) {
  const pessoa = await trx.selectFrom('usuarios').select('id').where('email', '=', pedido.email).where('papel', 'in', ['membro', 'admin']).executeTakeFirst()
  if (!pessoa) throw new ErroApi('entrada_invalida', [{ campo: 'email', mensagem: 'Não há membro com este e-mail.' }])
  const novo = await trx
    .insertInto('membros_revista')
    .values({ revista_id: revista.id, usuario_id: pessoa.id, papel: pedido.papel, adicionado_por: editorId })
    .onConflict((oc) => oc.doNothing())
    .returning('usuario_id')
    .executeTakeFirst()
  if (novo) {
    const texto = `Você agora é ${descricaoPapel(pedido.papel)} da revista ${revista.nome}.`
    await avisarComLink(trx, pessoa.id, { tipo: 'membro_revista_adicionado', texto, link: `/r/${revista.sigla}` })
  }
}

// Convites do revisor nesta revista que ainda podem ser cancelados: pendentes ou aceitos sem parecer entregue.
async function convitesAbertos(trx: Transacao, revistaId: string, revisorId: string) {
  return trx
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('manuscritos as m', 'm.id', 'r.manuscrito_id')
    .select(['c.id', 'm.id as manuscrito_id', 'm.titulo'])
    .where('c.revisor_id', '=', revisorId)
    .where('m.revista_id', '=', revistaId)
    .where('c.situacao', 'in', ['pendente', 'aceito'])
    .where(({ not, exists, selectFrom }) =>
      not(exists(selectFrom('pareceres as p').select('p.id').whereRef('p.convite_id', '=', 'c.id').where('p.situacao', '=', 'entregue'))))
    .execute()
}

async function editoresDoManuscrito(trx: Transacao, revistaId: string, manuscritoId: string) {
  const comAcesso = await trx
    .selectFrom('acesso')
    .select('usuario_id')
    .where('manuscrito_id', '=', manuscritoId)
    .where('papel', '=', 'editor')
    .where('revogado_em', 'is', null)
    .execute()
  if (comAcesso.length > 0) return comAcesso.map((l) => l.usuario_id)
  const daRevista = await trx.selectFrom('editores_revista').select('usuario_id').where('revista_id', '=', revistaId).execute()
  return daRevista.map((l) => l.usuario_id)
}

const resumir = (titulo: string) => (titulo.length > 120 ? `${titulo.slice(0, 117)}...` : titulo)

async function cancelarConvites(trx: Transacao, revistaId: string, revisor: { id: string; nome: string }) {
  const convites = await convitesAbertos(trx, revistaId, revisor.id)
  if (convites.length === 0) return
  const ids = convites.map((c) => c.id)
  await trx.updateTable('convites_revisao').set({ situacao: 'cancelado', motivo_cancelamento: 'O revisor saiu da revista' }).where('id', 'in', ids).execute()
  await trx.updateTable('pareceres').set({ situacao: 'descartado' }).where('convite_id', 'in', ids).where('situacao', '=', 'rascunho').execute()
  const manuscritos = convites.map((c) => c.manuscrito_id)
  await trx
    .updateTable('acesso')
    .set({ revogado_em: new Date() })
    .where('usuario_id', '=', revisor.id)
    .where('papel', '=', 'revisor')
    .where('revogado_em', 'is', null)
    .where('manuscrito_id', 'in', manuscritos)
    .execute()
  for (const convite of convites) {
    const texto = `${revisor.nome} saiu da revista e o convite para '${resumir(convite.titulo)}' foi cancelado.`
    for (const editor of await editoresDoManuscrito(trx, revistaId, convite.manuscrito_id)) {
      await avisar(trx, editor, 'convite_cancelado', texto)
    }
  }
}

export async function removerMembro(trx: Transacao, revista: RevistaTravada, papel: Papel, usuarioId: string) {
  const removido = await trx
    .deleteFrom('membros_revista')
    .where('revista_id', '=', revista.id)
    .where('usuario_id', '=', usuarioId)
    .where('papel', '=', papel)
    .returning('usuario_id')
    .executeTakeFirst()
  if (!removido) throw new ErroApi('sem_acesso')
  const pessoa = await trx.selectFrom('usuarios').select('nome').where('id', '=', usuarioId).executeTakeFirstOrThrow()
  if (papel === 'revisor') await cancelarConvites(trx, revista.id, { id: usuarioId, nome: pessoa.nome ?? 'O revisor' })
  await avisar(trx, usuarioId, 'membro_revista_removido', `Você deixou de ser ${descricaoPapel(papel)} da revista ${revista.nome}.`)
}
