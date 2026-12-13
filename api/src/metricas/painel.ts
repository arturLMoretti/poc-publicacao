// Painel de métricas da revista (ADR-008; PRD seção 2): soma as contagens dos últimos N dias.
// Quem pode ver é conferido na rota (rotas/metricas.ts).
import { sql } from 'kysely'
import type { PainelMetricas } from '@poc/compartilhado/metricas.ts'
import type { Banco } from '../banco.ts'

type Linha = { tipo: string; detalhe: string | null; total: number }

async function somar(banco: Banco, revistaId: string, desde: string) {
  const { rows } = await sql<Linha>`
    SELECT tipo, detalhe, sum(contagem)::int AS total
    FROM metricas_diarias
    WHERE revista_id = ${revistaId} AND dia >= ${desde}::date
    GROUP BY tipo, detalhe
  `.execute(banco)
  return rows
}

const igual = (valor: string) => (d: string | null) => d === valor

function somador(linhas: Linha[]) {
  return (tipo: string, detalhe?: (d: string | null) => boolean) =>
    linhas.filter((l) => l.tipo === tipo && (!detalhe || detalhe(l.detalhe))).reduce((s, l) => s + l.total, 0)
}

const diaEmSp = (data: Date) => data.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

export async function lerMetricas(banco: Banco, revistaId: string, dias: number, agora = new Date()): Promise<PainelMetricas> {
  const desde = diaEmSp(new Date(agora.getTime() - (dias - 1) * 24 * 60 * 60 * 1000))
  const linhas = await somar(banco, revistaId, desde)
  const total = somador(linhas)
  // Um registro conta como compartilhado se teve ao menos um compartilhamento no período (meta: 50% das publicações).
  const compartilhados = (await registrosCompartilhados(banco, revistaId, desde)).length
  return {
    desde,
    ate: diaEmSp(agora),
    submetidos: total('manuscrito_submetido'),
    publicacoes: { emitidas: total('publicacao_emitida'), comResumoSimples: total('publicacao_emitida', igual('com_resumo_simples')), compartilhadas: compartilhados },
    aberturas: {
      direto: total('registro_aberto', igual('direto')),
      buscador: total('registro_aberto', igual('buscador')),
      rede_social: total('registro_aberto', igual('rede_social')),
      outro: total('registro_aberto', igual('outro')),
    },
    citacoes: { copiadas: total('citacao_copiada', (d) => d === 'abnt' || d === 'apa'), baixadas: total('citacao_copiada', (d) => d === 'bib' || d === 'ris') },
    transparencia: { sim: total('transparencia_respondida', igual('sim')), nao: total('transparencia_respondida', igual('nao')) },
    cartas: {
      enviadas: total('carta_enviada'),
      comPontoSemResposta: total('carta_enviada', (d) => d?.startsWith('pendentes') ?? false),
      comPontoLigado: total('carta_enviada', (d) => d?.endsWith('_ligado') ?? false),
    },
    pareceres: { noPrazo: total('parecer_entregue', igual('no_prazo')), atrasados: total('parecer_entregue', igual('atrasado')) },
    convites: { aceitos: total('convite_respondido', igual('aceito')), recusados: total('convite_respondido', igual('recusado')) },
    retiradas: { pedidas: total('retirada_pedida'), aceitas: total('retirada_decidida', igual('aceita')), recusadas: total('retirada_decidida', igual('recusada')) },
  }
}

async function registrosCompartilhados(banco: Banco, revistaId: string, desde: string) {
  return banco
    .selectFrom('metricas_diarias')
    .select('registro_id')
    .distinct()
    .where('revista_id', '=', revistaId)
    .where('tipo', '=', 'link_compartilhado')
    .where('registro_id', 'is not', null)
    .where('dia', '>=', sql<Date>`${desde}::date`)
    .execute()
}
