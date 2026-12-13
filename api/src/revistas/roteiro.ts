// Roteiro de revisão por seção (RF-026; FL-014): o admin grava, o revisor lê ao lado do texto (FL-012).
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import type { OrientacaoSecao, PedidoRoteiro } from '@poc/compartilhado/revisao.ts'
import type { Banco, Transacao } from '../banco.ts'

const ordem = (secao: string) => MODELO_SECOES.findIndex((s) => s.chave === secao)

// Na ordem das seções do modelo, para o revisor ler na mesma ordem do texto.
export async function lerRoteiro(banco: Banco | Transacao, revistaId: string): Promise<OrientacaoSecao[]> {
  const linhas = await banco.selectFrom('roteiros_secao').select(['secao', 'orientacao']).where('revista_id', '=', revistaId).execute()
  return linhas.sort((a, b) => ordem(a.secao) - ordem(b.secao))
}

// Troca o roteiro inteiro: seção com orientação fica; seção vazia ou ausente sai.
export async function gravarRoteiro(trx: Transacao, revistaId: string, pedido: PedidoRoteiro) {
  const preenchidas = pedido.secoes.filter((s) => s.orientacao !== '')
  const ficam = preenchidas.map((s) => s.secao)
  let apagar = trx.deleteFrom('roteiros_secao').where('revista_id', '=', revistaId)
  if (ficam.length > 0) apagar = apagar.where('secao', 'not in', ficam)
  await apagar.execute()
  for (const s of preenchidas) {
    await trx
      .insertInto('roteiros_secao')
      .values({ revista_id: revistaId, secao: s.secao, orientacao: s.orientacao })
      .onConflict((oc) => oc.columns(['revista_id', 'secao']).doUpdateSet({ orientacao: s.orientacao }))
      .execute()
  }
}
