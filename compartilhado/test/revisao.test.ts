// Mensagens dos esquemas da revisão: cada limite fala em português e diz o tamanho.
import { describe, expect, it } from 'vitest'
import { pedidoParecer, pedidoResposta, rotuloPonto } from '../src/revisao.ts'

const mensagens = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues.map((i) => i.message) ?? []

describe('esquemas da revisão', () => {
  it('cada campo longo do parecer diz quantos caracteres tem e o limite', () => {
    const vazio = { resumoTrabalho: null, pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: null, notaEditor: null }
    const longo = (n: number) => 'a'.repeat(n)
    const r = pedidoParecer.safeParse({ ...vazio, resumoTrabalho: longo(5001), pontosMaiores: longo(10001), pontosMenores: longo(10001), pontosFortes: longo(5001), notaEditor: longo(5001) })
    expect(mensagens(r)).toEqual([
      'O resumo do trabalho tem 5001 caracteres. O limite é 5000.',
      'Os pontos maiores têm 10001 caracteres. O limite é 10000.',
      'Os pontos menores têm 10001 caracteres. O limite é 10000.',
      'Os pontos fortes têm 5001 caracteres. O limite é 5000.',
      'A nota ao editor tem 5001 caracteres. O limite é 5000.',
    ])
  })

  it('aceitar com conflito pede a descrição; recusar pede motivo', () => {
    expect(mensagens(pedidoResposta.safeParse({ aceitar: true, temConflito: true }))).toEqual(['Descreva o conflito de interesses.'])
    expect(pedidoResposta.safeParse({ aceitar: true, temConflito: false }).success).toBe(true)
    expect(mensagens(pedidoResposta.safeParse({ aceitar: true, temConflito: true, descricaoConflito: 'a'.repeat(1001) }))).toContain('Use no máximo 1000 caracteres na descrição do conflito.')
    expect(mensagens(pedidoResposta.safeParse({ aceitar: false, motivo: ' ' }))).toEqual(['Diga em poucas palavras por que recusa. Só o editor lê.'])
  })

  it('o rótulo do ponto junta revisor e número', () => {
    expect(rotuloPonto(2, 3)).toBe('R2.3')
  })
})
