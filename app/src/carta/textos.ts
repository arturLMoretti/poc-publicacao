// Textos da segunda rodada: a ação de cada resposta, a marca do revisor e a carta enviada em texto simples.
import { ROTULO_ACAO, ROTULO_MARCA, type AcaoResposta, type CartaEnviada, type Marca } from '@poc/compartilhado/carta.ts'
import type { Recomendacao } from '@poc/compartilhado/revisao.ts'
import { dataDia } from '@/manuscritos/textos'
import { nomeSecao } from '@/revisao/textos'

export const rotuloAcao = (a: AcaoResposta | null | undefined) => (a ? (ROTULO_ACAO.get(a) ?? a) : 'Sem resposta')
export const opcoesAcao = [{ valor: '', nome: 'Ainda sem resposta' }, ...[...ROTULO_ACAO].map(([valor, nome]) => ({ valor, nome }))]
export const rotuloMarca = (m: Marca | null) => (m ? (ROTULO_MARCA.get(m) ?? m) : 'Sem marca')
export const opcoesMarca = [{ valor: '', nome: 'Escolha' }, ...[...ROTULO_MARCA].map(([valor, nome]) => ({ valor, nome }))]

const PEDIDOS = new Map<Recomendacao, string>([
  ['revisao_menor', 'revisão menor'],
  ['revisao_maior', 'revisão maior'],
])

// "O editor pediu revisão maior. Você pode reenviar até 10/01/2027."
export function linhaDaDecisao(decisao: Recomendacao, prazo: string | null) {
  const pedido = `O editor pediu ${PEDIDOS.get(decisao) ?? 'uma nova versão'}.`
  return prazo ? `${pedido} Você pode reenviar até ${dataDia(prazo)}.` : pedido
}

export const prazoVencido = (prazo: string | null, agora = Date.now()) => prazo !== null && Date.parse(prazo) < agora

type Item = CartaEnviada['itens'][number]

// A mudança apontada numa resposta "alterei": a seção e o trecho da nova versão.
export const textoMudanca = (i: Item) => (i.resposta?.acao === 'alterei' && i.resposta.secao ? `${nomeSecao(i.resposta.secao)}: "${i.resposta.trecho ?? ''}"` : '')

// A carta em texto simples, para baixar: Revisor · Ponto · Resposta · Mudança.
export function cartaEmTexto(c: CartaEnviada, titulo: string) {
  const linhas = [
    `Carta de resposta · ${titulo}`,
    `Rodada ${c.rodada} · V${c.versaoAnterior} para V${c.versaoNova} · enviada em ${dataDia(c.enviadaEm)}`,
    '',
    'Resumo das mudanças:',
    c.resumoMudancas,
    '',
  ]
  for (const i of c.itens) {
    linhas.push(`Revisor ${i.numeroRevisor} · ${i.rotulo} · ${nomeSecao(i.secao)}`, `Ponto: ${i.texto}`, `Trecho: "${i.trecho}"`)
    linhas.push(`Resposta (${rotuloAcao(i.resposta?.acao)}): ${i.resposta?.texto ?? ''}`.trimEnd())
    const mudanca = textoMudanca(i)
    if (mudanca) linhas.push(`Mudança: ${mudanca}`)
    linhas.push('')
  }
  if (c.avisosIgnorados.length > 0) linhas.push('Avisos no envio:', ...c.avisosIgnorados.map((a) => `- ${a}`))
  return linhas.join('\n').trimEnd() + '\n'
}
