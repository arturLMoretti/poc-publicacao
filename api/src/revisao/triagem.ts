// Triagem e painel do editor (RF-007, RF-016; FL-006). Abrir um manuscrito submetido registra "Recebido pelo
// editor"; recusar na triagem exige motivo, que o autor lê. Seguir para a revisão é convidar o primeiro revisor.
import type { z } from 'zod'
import type { Etapa } from '@poc/compartilhado/manuscritos.ts'
import type { Painel, pedidoTriagem } from '@poc/compartilhado/revisao.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { abrirComoEditor } from '../manuscritos/acesso.ts'
import { avisarAutores, registrarEvento, resumir } from './comum.ts'
import { mudarEtapa } from './etapas.ts'

export async function triar(trx: Transacao, usuario: Usuario, id: string, pedido: z.output<typeof pedidoTriagem>) {
  const m = await abrirComoEditor(trx, usuario, id)
  const base = { papel: 'editor' as const, ator: usuario.id, versao: m.versao_atual }
  if (pedido.acao === 'receber') {
    // Receber de novo não muda nada: só a primeira abertura conta.
    if (m.etapa !== 'submetido') return
    await mudarEtapa(trx, m, 'triagem', m.prazo_em)
    await registrarEvento(trx, m.id, { ...base, tipo: 'recebido_pelo_editor', visivelPara: ['autor', 'editor'] })
    return
  }
  await mudarEtapa(trx, m, 'recusado', null)
  await registrarEvento(trx, m.id, { ...base, tipo: 'recusado_na_triagem', visivelPara: ['autor', 'editor'], motivo: pedido.motivo })
  await avisarAutores(trx, m, 'recusado_na_triagem', `'${resumir(m.titulo)}' foi recusado na triagem. O motivo está na linha do tempo.`)
}

export async function lerPainel(banco: Banco, usuario: Usuario, revistaId: string): Promise<Painel> {
  const revista = await banco.selectFrom('revistas').selectAll().where('id', '=', revistaId).executeTakeFirstOrThrow()
  const linhas = await banco
    .selectFrom('manuscritos as m')
    .leftJoin('acesso as a', (j) =>
      j.onRef('a.manuscrito_id', '=', 'm.id').on('a.papel', '=', 'autor').on('a.usuario_id', '=', usuario.id).on('a.revogado_em', 'is', null))
    .select(['m.id', 'm.titulo', 'm.etapa', 'm.etapa_desde', 'm.prazo_em', 'm.versao_atual', 'm.updated_at', 'a.usuario_id as autor'])
    .where('m.revista_id', '=', revistaId)
    .where('m.etapa', '!=', 'rascunho')
    .where('m.deleted_at', 'is', null)
    .orderBy('m.etapa_desde')
    .execute()
  return {
    revista: {
      sigla: revista.sigla,
      nome: revista.nome,
      prazos: {
        triagem: revista.prazo_triagem_dias,
        aceite: revista.prazo_aceite_dias,
        parecer: revista.prazo_parecer_dias,
        respostaAutor: revista.prazo_resposta_autor_dias,
      },
    },
    manuscritos: linhas.map((l) => ({
      id: l.id,
      titulo: l.titulo,
      revista: { sigla: revista.sigla, nome: revista.nome },
      // O banco só aceita as etapas da lista (CHECK da migração 0004).
      etapa: l.etapa as Etapa,
      etapaDesde: l.etapa_desde.toISOString(),
      prazoEm: l.prazo_em?.toISOString() ?? null,
      versaoAtual: l.versao_atual,
      atualizadoEm: l.updated_at.toISOString(),
      souAutor: l.autor !== null,
    })),
  }
}
