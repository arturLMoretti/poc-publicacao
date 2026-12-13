// Conferência da nova versão pelo revisor da rodada anterior (RF-015; FL-013): os pontos dele com a resposta do autor
// ao lado, as seções que ele comentou (em destaque as que mudaram) e a marca de atendimento de cada ponto, que entra
// no parecer da nova rodada. Revisor novo na rodada não tem o que conferir.
import type { AcaoResposta, Conferencia, Marca } from '@poc/compartilhado/carta.ts'
import { rotuloPonto } from '@poc/compartilhado/revisao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { secoesGravadas } from '../manuscritos/rascunho.ts'
import { pontosDoRevisor } from './pontos.ts'

type Leitor = Banco | Transacao

export interface ConviteDaConferencia {
  manuscritoId: string
  rodada: number
  secoes: unknown
  numeroRevisor: number
  parecerId: string | null
}

async function rodadaAnterior(banco: Leitor, manuscritoId: string, numero: number) {
  return banco
    .selectFrom('rodadas as r')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .leftJoin('cartas_resposta as c', (j) => j.onRef('c.rodada_id', '=', 'r.id').on('c.situacao', '=', 'enviada'))
    .select(['v.numero as versao', 'v.secoes', 'c.id as carta_id'])
    .where('r.manuscrito_id', '=', manuscritoId)
    .where('r.numero', '=', numero)
    .executeTakeFirst()
}

async function marcasDe(banco: Leitor, parecerId: string | null) {
  if (!parecerId) return new Map<string, Marca>()
  const linhas = await banco.selectFrom('atendimentos_ponto').select(['ponto_id', 'marca']).where('parecer_id', '=', parecerId).execute()
  // O banco só aceita as marcas da lista (CHECK da migração 0005).
  return new Map(linhas.map((l) => [l.ponto_id, l.marca as Marca]))
}

async function respostasDe(banco: Leitor, cartaId: string | null) {
  if (!cartaId) return new Map<string, { acao: string; texto: string | null; secao: string | null; trecho_inicio: number | null; trecho_fim: number | null }>()
  const linhas = await banco.selectFrom('respostas_ponto').select(['ponto_id', 'acao', 'texto', 'secao', 'trecho_inicio', 'trecho_fim']).where('carta_id', '=', cartaId).execute()
  return new Map(linhas.map((l) => [l.ponto_id, l]))
}

// Pontos do revisor na rodada anterior, com a id de cada um, para marcar e para conferir a entrega.
export async function pontosParaConferir(banco: Leitor, c: Pick<ConviteDaConferencia, 'manuscritoId' | 'rodada' | 'numeroRevisor'>) {
  return c.rodada > 1 ? pontosDoRevisor(banco, c.manuscritoId, c.rodada - 1, c.numeroRevisor) : []
}

export async function conferenciaDe(banco: Leitor, c: ConviteDaConferencia): Promise<Conferencia | null> {
  const pontos = await pontosParaConferir(banco, c)
  const anterior = pontos.length > 0 ? await rodadaAnterior(banco, c.manuscritoId, c.rodada - 1) : undefined
  if (!anterior) return null
  const antes = secoesGravadas(anterior.secoes)
  const depois = secoesGravadas(c.secoes)
  const textoDe = (lista: typeof antes, chave: string) => lista.find((s) => s.chave === chave)?.texto ?? ''
  const marcas = await marcasDe(banco, c.parecerId)
  const respostas = await respostasDe(banco, anterior.carta_id)
  const comentadas = antes.filter((s) => pontos.some((p) => p.ponto.secao === s.chave))
  return {
    versaoAnterior: anterior.versao,
    secoes: comentadas.map((s) => ({ chave: s.chave, titulo: s.titulo, mudou: s.texto !== textoDe(depois, s.chave) })),
    pontos: pontos.map((p) => {
      const r = respostas.get(p.id)
      const trechoNovo = r && r.trecho_inicio !== null && r.trecho_fim !== null ? textoDe(depois, r.secao ?? '').slice(r.trecho_inicio, r.trecho_fim) : null
      return {
        ...p.ponto,
        // O banco só aceita as ações da lista (CHECK da migração 0005).
        resposta: r ? { acao: r.acao as AcaoResposta, texto: r.texto, secao: r.secao, trecho: trechoNovo } : null,
        marca: marcas.get(p.id) ?? null,
        trechoMudou: !textoDe(depois, p.ponto.secao).includes(p.ponto.trecho),
      }
    }),
  }
}

// As marcas de um ou mais pareceres, com o rótulo do ponto marcado: entram no parecer liberado (RF-015).
export async function atendimentosDe(banco: Leitor, parecerIds: string[]) {
  if (parecerIds.length === 0) return []
  const linhas = await banco
    .selectFrom('atendimentos_ponto as a')
    .innerJoin('pontos as p', 'p.id', 'a.ponto_id')
    .select(['a.parecer_id', 'a.marca', 'p.numero_revisor', 'p.numero'])
    .where('a.parecer_id', 'in', parecerIds)
    .orderBy('p.numero')
    .execute()
  // O banco só aceita as marcas da lista (CHECK da migração 0005).
  return linhas.map((l) => ({ parecerId: l.parecer_id, rotulo: rotuloPonto(l.numero_revisor, l.numero), marca: l.marca as Marca }))
}
