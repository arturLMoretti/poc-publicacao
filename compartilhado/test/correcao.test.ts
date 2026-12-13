// Regras compartilhadas da correção, retratação e retirada (RF-023, RF-033): mensagens, frases do aviso público e
// os formatos aceitos pela API.
import { describe, expect, it } from 'vitest'
import { avisoDeRetirada, avisoDeRetratacao, entradaCorrecao, entradaRetratacao, frase, MAX_MOTIVO, notaDaCorrecao, secoesDoModelo } from '../src/correcao.ts'
import { MODELO_SECOES } from '../src/manuscritos.ts'
import { caminhoDaVersao, dataCurta } from '../src/publicacoes.ts'
import { aguardandoCoautores, avisoDeRecusa, entradaDecisaoRetirada, entradaManifestacao, entradaRetirada } from '../src/retirada.ts'

const mensagens = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues.map((i) => i.message) ?? []

describe('frases dos avisos', () => {
  it('data curta no horário de São Paulo e ponto final sem dobrar', () => {
    expect(dataCurta('2026-12-14T02:00:00.000Z')).toBe('13/12/2026')
    expect(frase('Erro fictício')).toBe('Erro fictício.')
    expect(frase(' Erro fictício? ')).toBe('Erro fictício?')
    expect(notaDaCorrecao('2026-12-20T12:00:00.000Z', 'Tabela 2 corrigida')).toBe('Versão corrigida em 20/12/2026: Tabela 2 corrigida.')
    expect(avisoDeRetratacao({ em: '2026-12-21T12:00:00.000Z', motivo: 'Dados inconsistentes' })).toBe('Esta publicação foi retratada em 21/12/2026. Motivo: Dados inconsistentes.')
    expect(avisoDeRetirada({ em: '2026-12-22T12:00:00.000Z', motivo: 'Pedido do autor.' })).toBe('Retirado a pedido do autor em 22/12/2026. Motivo: Pedido do autor.')
    expect(aguardandoCoautores('2026-12-28T12:00:00.000Z')).toBe('Os coautores podem se manifestar até 28/12/2026.')
    expect(avisoDeRecusa('Título', 'Cabe numa correção.')).toBe('O editor recusou a retirada de "Título". Motivo: Cabe numa correção.')
    expect(caminhoDaVersao('2026.00042', 2)).toBe('/REQ/2026.00042.v2')
  })

  it('seções sempre na ordem do modelo, com título, e vazias quando faltam', () => {
    const secoes = secoesDoModelo([{ chave: 'conclusao', texto: 'Fim fictício.' }])
    expect(secoes.map((s) => s.chave)).toEqual(MODELO_SECOES.map((s) => s.chave))
    expect(secoes.find((s) => s.chave === 'conclusao')).toEqual({ chave: 'conclusao', titulo: 'Conclusão', texto: 'Fim fictício.' })
    expect(secoes.find((s) => s.chave === 'introducao')?.texto).toBe('')
  })
})

describe('entradas', () => {
  const correcao = {
    titulo: 'Título fictício',
    resumo: 'Resumo.',
    resumoSimples: null,
    palavrasChave: ['a', 'b', 'c'],
    secoes: [],
    autores: [{ nome: 'Ana Autora', afiliacao: 'Universidade', orcid: '', correspondente: true }],
    nota: 'Nota.',
  }

  it('correção pede nota, autores e no máximo um correspondente', () => {
    expect(entradaCorrecao.safeParse(correcao).success).toBe(true)
    expect(mensagens(entradaCorrecao.safeParse({ ...correcao, nota: '  ' }))).toEqual(['Escreva o que mudou nesta correção. A nota fica visível na página.'])
    expect(mensagens(entradaCorrecao.safeParse({ ...correcao, autores: [] }))).toEqual(['A publicação precisa de ao menos um autor.'])
    const dois = [...correcao.autores, { ...correcao.autores[0], nome: 'Beto Coautor' }]
    expect(mensagens(entradaCorrecao.safeParse({ ...correcao, autores: dois }))).toEqual(['Só um autor pode ser o correspondente.'])
    expect(mensagens(entradaRetratacao.safeParse({ motivo: 'x'.repeat(MAX_MOTIVO + 1) }))).toEqual([`Use no máximo ${MAX_MOTIVO} caracteres no motivo.`])
  })

  it('retirada pede motivo e a confirmação; manifestação pede texto; recusa pede motivo', () => {
    expect(mensagens(entradaRetirada.safeParse({ motivo: '', avisouCoautoresSemConta: false }))).toEqual(['Escreva o motivo do pedido.'])
    expect(mensagens(entradaManifestacao.safeParse({ texto: ' ' }))).toEqual(['Escreva a sua manifestação.'])
    expect(entradaDecisaoRetirada.safeParse({ decisao: 'aceitar' }).success).toBe(true)
    expect(mensagens(entradaDecisaoRetirada.safeParse({ decisao: 'recusar', motivo: '' }))).toEqual(['Escreva o motivo da recusa.'])
    expect(entradaDecisaoRetirada.safeParse({ decisao: 'apagar' }).success).toBe(false)
  })
})
