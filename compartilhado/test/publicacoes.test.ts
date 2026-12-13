// Registro, datas e conferência dos metadados do depósito (RF-019; FL-009).
import { describe, expect, it } from 'vitest'
import {
  autoresSemOrcid, caminhoDaRevista, caminhoDoRegistro, codigoDe, dataPorExtenso, diaDaPublicacao, faltasParaPublicar, mensagemFaltas,
  mensagemSemOrcid, sufixoDe, sufixoRegistro,
} from '../src/publicacoes.ts'

describe('registro', () => {
  it('monta sufixo, código e endereço no formato REQ/ANO.NNNNN', () => {
    expect(sufixoDe(2026, 42)).toBe('2026.00042')
    expect(codigoDe('2026.00042')).toBe('REQ/2026.00042')
    expect(caminhoDoRegistro('2026.00042')).toBe('/REQ/2026.00042')
    expect(caminhoDaRevista('RFT')).toBe('/revista/RFT')
    expect(sufixoRegistro.safeParse('2026.00042').success).toBe(true)
    expect(sufixoRegistro.safeParse('REQ/2026.00042').success).toBe(false)
    expect(sufixoRegistro.safeParse('2026.42').success).toBe(false)
  })

  it('usa o dia de São Paulo: 1h da manhã UTC do dia 1º ainda é o ano anterior lá', () => {
    expect(diaDaPublicacao('2027-01-01T01:00:00Z')).toEqual({ ano: 2026, mes: 12, dia: 31 })
    expect(dataPorExtenso('2026-03-05T15:00:00Z')).toBe('5 de março de 2026')
  })
})

describe('conferência antes de publicar', () => {
  const completa = { titulo: 'T', resumo: 'R', licenca: 'CC-BY-4.0', autores: [{ nome: 'Ana', afiliacao: 'U', orcid: '0000-0002-1825-0097' }] }

  it('não acusa nada quando os campos do depósito estão completos', () => {
    expect(faltasParaPublicar(completa)).toEqual([])
  })

  it('lista o que falta, inclusive a afiliação de cada autor', () => {
    const faltas = faltasParaPublicar({ titulo: ' ', resumo: null, licenca: '', autores: [{ nome: 'Beto', afiliacao: '', orcid: null }] })
    expect(faltas).toEqual(['título', 'resumo', 'licença', 'afiliação de Beto'])
    expect(mensagemFaltas(faltas)).toBe('Para publicar, falta: título, resumo, licença, afiliação de Beto.')
    expect(faltasParaPublicar({ ...completa, autores: [] })).toEqual(['autores'])
  })

  it('a falta de ORCID só avisa, no singular e no plural', () => {
    expect(mensagemSemOrcid(autoresSemOrcid(completa))).toBeNull()
    expect(mensagemSemOrcid(1)).toBe('1 autor sem ORCID. Dá para publicar; o ORCID ajuda no depósito de DOI depois.')
    const doisSem = { ...completa, autores: [{ nome: 'A', afiliacao: 'U', orcid: '' }, { nome: 'B', afiliacao: 'U', orcid: null }] }
    expect(mensagemSemOrcid(autoresSemOrcid(doisSem))).toBe('2 autores sem ORCID. Dá para publicar; o ORCID ajuda no depósito de DOI depois.')
  })
})
