// As cinco checagens da carta de resposta (RF-014; FL-003) e os textos da conferência (FL-013).
import { describe, expect, it } from 'vitest'
import { checarCarta, pedidoCarta, secoesAlteradas, textoFaltamMarcas, type EntradaChecagem } from '../src/carta.ts'

const metodos = { chave: 'metodos', titulo: 'Materiais e métodos', texto: 'Métodos fictícios.' }
const resultados = { chave: 'resultados', titulo: 'Resultado experimental', texto: 'Resultados fictícios.' }
const antes = [metodos, resultados]
const base = (mudar: Partial<EntradaChecagem> = {}): EntradaChecagem => ({
  pontos: [
    { rotulo: 'R1.1', secao: 'metodos', inicio: 0, fim: 8 },
    { rotulo: 'R2.1', secao: 'metodos', inicio: 4, fim: 12 },
  ],
  respostas: [
    { ponto: 'R1.1', acao: 'esclareci', texto: 'Fictício.', secao: null },
    { ponto: 'R2.1', acao: 'esclareci', texto: 'Fictício.', secao: null },
  ],
  antes,
  depois: antes,
  ...mudar,
})
const tipos = (e: EntradaChecagem) => checarCarta(e).map((a) => a.tipo)

describe('checagens da carta (RF-014)', () => {
  it('sem nada fora do lugar, nenhum aviso', () => {
    expect(checarCarta(base())).toEqual([])
  })

  it('1: "alterei" numa seção que não mudou', () => {
    const e = base({ respostas: [{ ponto: 'R1.1', acao: 'alterei', texto: null, secao: 'metodos' }, { ponto: 'R2.1', acao: 'alterei', texto: null, secao: 'metodos' }] })
    expect(checarCarta(e).map((a) => a.mensagem)).toEqual([
      'R1.1 está como "alterei", mas a seção Materiais e métodos não mudou.',
      'R2.1 está como "alterei", mas a seção Materiais e métodos não mudou.',
    ])
  })

  it('2: pontos sobre o mesmo trecho com respostas diferentes; trechos separados não contam', () => {
    const diferentes = base({ respostas: [{ ponto: 'R1.1', acao: 'esclareci', texto: 'A.', secao: null }, { ponto: 'R2.1', acao: 'discordo', texto: 'B.', secao: null }] })
    expect(checarCarta(diferentes)).toEqual([{ tipo: 'mesmo_trecho', mensagem: 'R1.1 e R2.1 falam do mesmo trecho e têm respostas diferentes.', ponto: 'R1.1', secao: 'metodos' }])
    const separados = { ...diferentes, pontos: [{ rotulo: 'R1.1', secao: 'metodos', inicio: 0, fim: 4 }, { rotulo: 'R2.1', secao: 'metodos', inicio: 4, fim: 8 }] }
    expect(checarCarta(separados)).toEqual([])
  })

  it('3: ponto sem resposta, com atalho para o ponto', () => {
    expect(checarCarta(base({ respostas: [] }))).toEqual([
      { tipo: 'sem_resposta', mensagem: 'R1.1 ainda não tem resposta.', ponto: 'R1.1', secao: 'metodos' },
      { tipo: 'sem_resposta', mensagem: 'R2.1 ainda não tem resposta.', ponto: 'R2.1', secao: 'metodos' },
    ])
  })

  it('4: citação de ponto que não existe, uma vez por rótulo; rótulos de rodadas anteriores existem', () => {
    const e = base({ respostas: [{ ponto: 'R1.1', acao: 'esclareci', texto: 'Ver R3.1 e R1.9 e R3.1.', secao: null }, { ponto: 'R2.1', acao: 'esclareci', texto: 'Ver R1.1.', secao: null }], rotulosAnteriores: ['R1.9'] })
    expect(checarCarta(e).map((a) => a.mensagem)).toEqual(['A resposta cita R3.1, que não existe.'])
  })

  it('5: seção mudou sem nenhum "alterei" ligado a ela', () => {
    const depois = [metodos, { ...resultados, texto: 'Resultados revistos.' }]
    expect(checarCarta(base({ depois }))).toEqual([
      { tipo: 'mudanca_sem_ponto', mensagem: 'A seção Resultado experimental mudou, mas nenhum ponto está ligado a essa mudança.', ponto: null, secao: 'resultados' },
    ])
    const ligada = base({ depois, respostas: [{ ponto: 'R1.1', acao: 'alterei', texto: null, secao: 'resultados' }, { ponto: 'R2.1', acao: 'alterei', texto: null, secao: 'resultados' }] })
    expect(tipos(ligada)).toEqual([])
  })

  it('seções alteradas contam seção nova e seção que sumiu', () => {
    expect(secoesAlteradas(antes, [{ chave: 'metodos', texto: 'Métodos fictícios.' }, { chave: 'nova', texto: 'x' }])).toEqual(['resultados', 'nova'])
  })
})

describe('pedido da carta (RF-013)', () => {
  const texto = { titulo: 'Título fictício', resumo: null, palavrasChave: [], declaracaoConflito: null, resumoSimples: null, secoes: [] }
  it('discordo sem justificativa e alterei sem trecho são recusados com o rótulo do ponto', () => {
    const r = pedidoCarta.safeParse({ texto, respostas: [{ ponto: 'R1.4', acao: 'discordo', texto: '', secao: null, trecho: null }, { ponto: 'R1.5', acao: 'alterei', texto: null, secao: 'metodos', trecho: '' }] })
    expect(r.success).toBe(false)
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Explique por que você discorda de R1.4.', 'Escolha a seção e o trecho da nova versão que você alterou em R1.5.'])
  })
})

it('texto de marcas que faltam, no singular e no plural', () => {
  expect(textoFaltamMarcas(1)).toBe('Marque o atendimento de 1 ponto para entregar.')
  expect(textoFaltamMarcas(3)).toBe('Marque o atendimento de 3 pontos para entregar.')
})
