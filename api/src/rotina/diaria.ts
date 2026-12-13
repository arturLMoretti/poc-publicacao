// Rotina diária (TRD: dentro do processo da API, no fuso de Brasília). Cada parte roda na própria transação, para que
// uma falha não desfaça as outras, e todas podem rodar de novo no mesmo dia sem repetir nada.
import { sql } from 'kysely'
import { emTransacao, type Banco, type Transacao } from '../banco.ts'
import { apagarExportacoesVencidas, gerarExportacoesPendentes, PASTA_EXPORTACOES_PADRAO } from '../conta/exportacao.ts'
import { atualizarRetiradas } from '../publicacao/retirada.ts'
import { enviarLembretes } from './lembretes.ts'

// Guarda dos avisos (esquema do banco, seção 4, decisão 2): 180 dias depois de lido; 1 ano se não foi lido.
export async function apagarAvisosAntigos(trx: Transacao, agora = new Date()) {
  const apagados = await trx
    .deleteFrom('avisos')
    .where((eb) =>
      eb.or([
        eb('lido_em', '<', sql<Date>`${agora}::timestamptz - interval '180 days'`),
        eb.and([eb('lido_em', 'is', null), eb('created_at', '<', sql<Date>`${agora}::timestamptz - interval '1 year'`)]),
      ]),
    )
    .executeTakeFirst()
  return Number(apagados.numDeletedRows)
}

export async function rodarRotinaDiaria(banco: Banco, agora = new Date(), pastaExportacoes = PASTA_EXPORTACOES_PADRAO) {
  const lembretes = await emTransacao(banco, null, (trx) => enviarLembretes(trx, agora))
  const retiradas = await emTransacao(banco, null, (trx) => atualizarRetiradas(trx))
  const avisosApagados = await emTransacao(banco, null, (trx) => apagarAvisosAntigos(trx, agora))
  // RF-031: o pedido que não foi gerado na hora sai aqui, dentro das 24 horas; o arquivo vencido sai com a linha.
  const exportacoesGeradas = await gerarExportacoesPendentes(banco, pastaExportacoes, agora)
  const exportacoesApagadas = await apagarExportacoesVencidas(banco, pastaExportacoes, agora)
  return { lembretes, ...retiradas, avisosApagados, exportacoesGeradas, exportacoesApagadas }
}
