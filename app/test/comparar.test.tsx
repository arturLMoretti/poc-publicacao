// Comparação de versões (RF-004, RNF-003; FL-003, FL-013): a diferença por palavra, o Web Worker e a tela.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { blocosDaVersao, compararBlocos, type Bloco } from '@/comparar/diferencas'
import { responder } from '@/comparar/trabalhador'
import { emRota, logado, membro, simularApi } from './api-falsa'
import { dia, ID, manuscritoDeTeste, versaoDeTeste } from './dados-segunda-rodada'

const comoMembro = { 'GET /api/eu': logado(membro) }

const intro = (texto: string) => ({ chave: 'introducao', titulo: 'Introdução', texto })
const metodos = { chave: 'metodos', titulo: 'Materiais e métodos', texto: 'A coluna operou à pressão de 5 bar.' }
const b = (chave: string, texto: string): Bloco => ({ chave, titulo: chave, texto })

describe('diferença por palavra (RF-004)', () => {
  it('classifica cada bloco: igual, alterado, reescrito, novo e tirado', () => {
    const antes = [b('a', 'igual aqui'), b('b', 'o teste usou cinco amostras fictícias'), b('c', 'um texto qualquer'), b('e', 'some')]
    const depois = [b('a', 'igual aqui'), b('b', 'o teste usou seis amostras fictícias'), b('c', 'tudo outro conteúdo, sem relação nenhuma'), b('d', 'nova')]
    const r = compararBlocos(antes, depois)
    expect(r.map((x) => [x.chave, x.situacao])).toEqual([['a', 'igual'], ['b', 'alterada'], ['c', 'reescrita'], ['e', 'removida'], ['d', 'nova']])
    expect(r[1]?.partes.filter((p) => p.tipo !== 'igual').map((p) => [p.tipo, p.texto])).toEqual([['removido', 'cinco'], ['inserido', 'seis']])
  })

  it('compara título, resumos, seções e conflito', () => {
    expect(blocosDaVersao(versaoDeTeste(1, [metodos])).map((x) => x.chave)).toEqual(['titulo', 'resumo', 'resumoSimples', 'metodos', 'declaracaoConflito'])
  })

  it('RNF-003: duas seções de 20 mil caracteres comparadas em menos de 1 segundo', () => {
    const palavras = Array.from({ length: 2600 }, (_, i) => `palavra${i % 97}`).join(' ').slice(0, 20000)
    const mudado = palavras.replaceAll('palavra13 ', 'termo13 ')
    const inicio = performance.now()
    const [r] = compararBlocos([b('s', palavras)], [b('s', mudado)])
    expect(performance.now() - inicio).toBeLessThan(1000)
    expect(r?.situacao).toBe('alterada')
  })

  it('o Web Worker responde com a comparação', () => {
    const enviar = vi.fn()
    responder(new MessageEvent('message', { data: { antes: [b('a', 'x')], depois: [b('a', 'y')] } }), enviar)
    expect(enviar).toHaveBeenCalledWith([expect.objectContaining({ chave: 'a', situacao: 'reescrita' })])
  })
})

const rotasComparar = (v2: ReturnType<typeof versaoDeTeste>) => ({
  ...comoMembro,
  [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste() },
  [`GET /api/manuscritos/${ID}/versoes/1`]: { corpo: versaoDeTeste(1, [intro('Texto fictício da Introdução.'), metodos]) },
  [`GET /api/manuscritos/${ID}/versoes/2`]: { corpo: v2 },
})

describe('tela de comparar (RF-004; FL-003, FL-013)', () => {
  it('lista as seções que mudaram e marca incluído e tirado por texto, não só por cor', async () => {
    simularApi(rotasComparar(versaoDeTeste(2, [intro('Texto revisto da Introdução.'), metodos])))
    emRota(`/m/${ID}/comparar`)
    const lista = await screen.findByRole('navigation', { name: 'Seções que mudaram' })
    expect(within(lista).getByText('Mudaram 1 de 6 partes do texto:')).toBeInTheDocument()
    expect(within(lista).getByRole('link', { name: 'Introdução' })).toHaveAttribute('href', '#secao-introducao')
    expect(screen.getByLabelText('incluído: revisto')).toBeInTheDocument()
    expect(screen.getByLabelText('tirado: fictício')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Materiais e métodos · sem mudanças' })).toBeInTheDocument()
  })

  it('seção reescrita aparece lado a lado', async () => {
    simularApi(rotasComparar(versaoDeTeste(2, [intro('Outro conteúdo, completamente diferente, escrito de novo.'), metodos])))
    emRota(`/m/${ID}/comparar?de=1&para=2&secao=introducao`)
    expect(await screen.findByRole('heading', { name: 'Introdução · seção reescrita' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Antes (V1)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Depois (V2)' })).toBeInTheDocument()
  })

  it('sem diferenças, diz isso; versões iguais pedem outra escolha', async () => {
    simularApi(rotasComparar(versaoDeTeste(2, [intro('Texto fictício da Introdução.'), metodos])))
    emRota(`/m/${ID}/comparar`)
    expect(await screen.findByText('Nenhuma diferença entre as versões.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Versão anterior'), { target: { value: '2' } })
    expect(await screen.findByText('Escolha duas versões diferentes.')).toBeInTheDocument()
  })

  it('com uma versão só, explica que ainda não há o que comparar', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste({ versoes: [{ numero: 1, criadaEm: dia }] }) } })
    emRota(`/m/${ID}/comparar`)
    expect(await screen.findByText(/tem uma versão só/)).toBeInTheDocument()
  })

  it('usa o Web Worker quando o navegador tem um, e calcula direto se ele falhar', async () => {
    class TrabalhadorFalso {
      onmessage: ((e: MessageEvent) => void) | null = null
      onerror: (() => void) | null = null
      terminate = vi.fn()
      postMessage(dados: { antes: Bloco[]; depois: Bloco[] }) {
        if (dados.depois.some((x) => x.texto.includes('falha'))) setTimeout(() => this.onerror?.(), 0)
        else setTimeout(() => this.onmessage?.(new MessageEvent('message', { data: compararBlocos(dados.antes, dados.depois) })), 0)
      }
    }
    vi.stubGlobal('Worker', TrabalhadorFalso)
    simularApi(rotasComparar(versaoDeTeste(2, [intro('Texto revisto da Introdução.'), metodos])))
    emRota(`/m/${ID}/comparar`)
    expect(await screen.findByLabelText('incluído: revisto')).toBeInTheDocument()
    simularApi(rotasComparar(versaoDeTeste(2, [intro('Texto fictício da Introdução, com falha.'), metodos])))
    emRota(`/m/${ID}/comparar`)
    await waitFor(() => expect(screen.getAllByLabelText(/incluído: /).length).toBeGreaterThan(1))
  })
})
