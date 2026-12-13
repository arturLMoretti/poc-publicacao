// Comparação de versões (RF-004, ADR-007): diferença por palavra dentro de cada bloco do texto, com jsdiff.
// Função pura: roda no Web Worker e, onde não há Worker (testes), direto na tela.
import { diffWordsWithSpace } from 'diff'
import type { Versao } from '@poc/compartilhado/manuscritos.ts'

export type Bloco = { chave: string; titulo: string; texto: string }
export type Parte = { tipo: 'igual' | 'inserido' | 'removido'; texto: string }
export type Situacao = 'igual' | 'alterada' | 'reescrita' | 'nova' | 'removida'
export type BlocoComparado = { chave: string; titulo: string; situacao: Situacao; antes: string; depois: string; partes: Parte[] }

// Abaixo desta fração de texto em comum, a seção foi reescrita e aparece lado a lado.
export const LIMITE_REESCRITA = 0.3

// Os blocos que se comparam: título, resumos, cada seção e a declaração de conflito.
export function blocosDaVersao(v: Pick<Versao, 'titulo' | 'resumo' | 'resumoSimples' | 'secoes' | 'declaracaoConflito'>): Bloco[] {
  return [
    { chave: 'titulo', titulo: 'Título', texto: v.titulo },
    { chave: 'resumo', titulo: 'Resumo', texto: v.resumo ?? '' },
    { chave: 'resumoSimples', titulo: 'Resumo em linguagem simples', texto: v.resumoSimples ?? '' },
    ...v.secoes,
    { chave: 'declaracaoConflito', titulo: 'Conflito de interesses', texto: v.declaracaoConflito ?? '' },
  ]
}

function partesDe(antes: string, depois: string): Parte[] {
  return diffWordsWithSpace(antes, depois).map((d) => ({ tipo: d.added ? 'inserido' : d.removed ? 'removido' : 'igual', texto: d.value }))
}

function situacaoDe(antes: string, depois: string, partes: Parte[]): Situacao {
  if (antes === depois) return 'igual'
  if (!antes) return 'nova'
  if (!depois) return 'removida'
  const emComum = partes.filter((p) => p.tipo === 'igual' && p.texto.trim()).reduce((n, p) => n + p.texto.length, 0)
  return emComum / Math.max(antes.length, depois.length) < LIMITE_REESCRITA ? 'reescrita' : 'alterada'
}

export function compararBlocos(antes: Bloco[], depois: Bloco[]): BlocoComparado[] {
  const chaves = [...new Set([...antes, ...depois].map((b) => b.chave))]
  return chaves.map((chave) => {
    const a = antes.find((b) => b.chave === chave)
    const d = depois.find((b) => b.chave === chave)
    const [ta, td] = [a?.texto ?? '', d?.texto ?? '']
    const partes = ta === td ? [{ tipo: 'igual' as const, texto: ta }] : partesDe(ta, td)
    return { chave, titulo: d?.titulo ?? a?.titulo ?? chave, situacao: situacaoDe(ta, td, partes), antes: ta, depois: td, partes }
  })
}

export const mudou = (b: BlocoComparado) => b.situacao !== 'igual'
