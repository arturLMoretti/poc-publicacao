// Pontos entregues de uma rodada, com a posição do trecho na versão comentada (RF-011, RF-013, RF-015). Só entram os
// pontos de pareceres entregues: o autor responde ao que foi liberado com a decisão.
import { rotuloPonto, type Ponto } from '@poc/compartilhado/revisao.ts'
import type { Banco, Transacao } from '../banco.ts'

type Leitor = Banco | Transacao

function consultaPontos(banco: Leitor) {
  return banco
    .selectFrom('pontos as p')
    .innerJoin('pareceres as pa', 'pa.id', 'p.parecer_id')
    .innerJoin('convites_revisao as c', 'c.id', 'pa.convite_id')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('versoes as v', 'v.id', 'p.versao_id')
    .select(['p.id', 'p.numero_revisor', 'p.numero', 'p.tipo', 'p.secao', 'p.trecho_texto', 'p.trecho_inicio', 'p.trecho_fim', 'p.texto', 'v.numero as versao'])
    .where('pa.situacao', '=', 'entregue')
    .orderBy('p.numero_revisor')
    .orderBy('p.numero')
}

type Linha = Awaited<ReturnType<ReturnType<typeof consultaPontos>['execute']>>[number]

const paraPonto = (p: Linha): Ponto => ({
  rotulo: rotuloPonto(p.numero_revisor, p.numero),
  numeroRevisor: p.numero_revisor,
  numero: p.numero,
  // O banco só aceita os tipos da lista (CHECK da migração 0005).
  tipo: p.tipo as Ponto['tipo'],
  secao: p.secao ?? '',
  trecho: p.trecho_texto ?? '',
  texto: p.texto,
  versao: p.versao,
})

export interface PontoDaRodada {
  id: string
  inicio: number
  fim: number
  ponto: Ponto
}

const paraDaRodada = (p: Linha): PontoDaRodada => ({ id: p.id, inicio: p.trecho_inicio ?? 0, fim: p.trecho_fim ?? 0, ponto: paraPonto(p) })

export async function pontosDaRodada(banco: Leitor, rodadaId: string): Promise<PontoDaRodada[]> {
  return (await consultaPontos(banco).where('r.id', '=', rodadaId).execute()).map(paraDaRodada)
}

// Pontos de um revisor numa rodada do manuscrito, pelo número da rodada.
export async function pontosDoRevisor(banco: Leitor, manuscritoId: string, rodada: number, numeroRevisor: number): Promise<PontoDaRodada[]> {
  const linhas = await consultaPontos(banco)
    .where('r.manuscrito_id', '=', manuscritoId)
    .where('r.numero', '=', rodada)
    .where('p.numero_revisor', '=', numeroRevisor)
    .execute()
  return linhas.map(paraDaRodada)
}

// Rótulos dos pontos das rodadas anteriores, que uma resposta pode citar sem aviso.
export async function rotulosAntesDe(banco: Leitor, manuscritoId: string, rodada: number): Promise<string[]> {
  const linhas = await consultaPontos(banco).where('r.manuscrito_id', '=', manuscritoId).where('r.numero', '<', rodada).execute()
  return linhas.map((p) => rotuloPonto(p.numero_revisor, p.numero))
}
