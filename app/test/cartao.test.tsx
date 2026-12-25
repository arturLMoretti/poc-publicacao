// Cartão de divulgação (RF-025; FL-004): desenho das duas imagens e tela do autor que baixa o post e o story.
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { desenharCartao, FORMATOS, linhasDoCartao, medidas, MENOR_CORPO, MENOR_TITULO, nomeDoArquivo, quebrar, CORES, type DadosCartao, type Formato, type Pincel } from '@/publicacao/cartao'
import { MENSAGEM_FALHA_CARTAO, MENSAGEM_SEM_CARTAO } from '@/publicacao/CartaoDivulgacao'
import { clicar, emRota, logado, membro, revistaRq, simularApi } from './api-falsa'

// Pincel falso: cada letra mede 0,55 do tamanho da fonte, perto de uma fonte sem serifa comum.
function pincelFalso() {
  const escritos: { texto: string; fonte: string; cor: string }[] = []
  const retangulos: { cor: string; largura: number; altura: number }[] = []
  const pincel: Pincel = {
    font: '400 10px sans-serif',
    fillStyle: '#000000',
    textBaseline: 'alphabetic',
    fillRect: (_x, _y, largura, altura) => retangulos.push({ cor: String(pincel.fillStyle), largura, altura }),
    fillText: (texto) => escritos.push({ texto, fonte: pincel.font, cor: String(pincel.fillStyle) }),
    measureText: (texto) => ({ width: texto.length * Number(/(\d+)px/.exec(pincel.font)?.[1] ?? 10) * 0.55 }),
  }
  return { pincel, escritos, retangulos }
}

const dados: DadosCartao = {
  titulo: 'Adsorção fictícia de H2S em zeólita NaY com ciclos de pressão',
  resumoSimples: 'Testamos um material fictício que segura um gás tóxico e o solta quando a pressão cai, para limpar o gás natural.',
  revista: revistaRq.nome,
  registro: 'REQ/2026.00042',
  endereco: 'https://app.teste/REQ/2026.00042',
}
const FORMATOS_TODOS = Object.keys(FORMATOS) as Formato[]

function conferirLimites(formato: Formato, d: DadosCartao) {
  const { pincel } = pincelFalso()
  const f = medidas(formato)
  const linhas = linhasDoCartao(pincel, formato, d)
  for (const l of linhas) {
    pincel.font = `400 ${l.tamanho}px sans-serif`
    expect(pincel.measureText(l.texto).width).toBeLessThanOrEqual(f.largura - 2 * f.margem)
    expect(l.y + l.tamanho).toBeLessThanOrEqual(f.altura - f.margem)
    expect(l.tamanho).toBeGreaterThanOrEqual(MENOR_CORPO)
  }
  const alturas = linhas.map((l) => l.y)
  expect(alturas).toEqual([...alturas].sort((a, b) => a - b))
  expect(new Set(alturas).size).toBe(alturas.length)
  return linhas
}

describe('desenho do cartão', () => {
  it.each(FORMATOS_TODOS)('%s: revista, título, resumo e registro dentro da imagem, com letra legível', (formato) => {
    const linhas = conferirLimites(formato, dados)
    const texto = linhas.map((l) => l.texto).join(' ')
    expect(texto).toContain(revistaRq.nome)
    expect(texto).toContain('Registro REQ/2026.00042')
    expect(texto).toContain('https://app.teste/REQ/2026.00042')
    expect(texto).toContain('Adsorção fictícia de H2S')
    expect(texto).toContain('limpar o gás natural.')
    expect(texto).not.toContain('…')
    expect(Math.max(...linhas.map((l) => l.tamanho))).toBeGreaterThanOrEqual(MENOR_TITULO)
  })

  it.each(FORMATOS_TODOS)('%s: texto longo demais é cortado com reticências, sem ficar pequeno nem sair da imagem', (formato) => {
    const longo = { ...dados, titulo: 'Título fictício muito comprido '.repeat(12), resumoSimples: 'Explicação fictícia que não termina nunca. '.repeat(20), revista: 'Revista Fictícia '.repeat(10) }
    const linhas = conferirLimites(formato, longo)
    expect(linhas.filter((l) => l.texto.endsWith('…')).length).toBeGreaterThanOrEqual(2)
    expect(linhas.at(-2)?.texto).toBe('Registro REQ/2026.00042')
  })

  it('sem resumo em linguagem simples, o cartão fica com o resto', () => {
    const linhas = conferirLimites('quadrado', { ...dados, resumoSimples: null })
    expect(linhas.map((l) => l.texto).join(' ')).not.toContain('gás natural')
    expect(linhas.at(-2)?.texto).toBe('Registro REQ/2026.00042')
  })

  it('endereço longo demais fica numa linha só, cortado', () => {
    const linhas = conferirLimites('quadrado', { ...dados, endereco: `https://app.teste/${'a'.repeat(200)}` })
    expect(linhas.at(-1)?.texto.endsWith('…')).toBe(true)
  })

  it('quebra por palavras e parte a palavra maior que a linha', () => {
    const { pincel } = pincelFalso()
    pincel.font = '400 10px sans-serif'
    expect(quebrar(pincel, 'um dois  três', 30)).toEqual(['um', 'dois', 'três'])
    expect(quebrar(pincel, 'abcdefghij', 22)).toEqual(['abcd', 'efgh', 'ij'])
    expect(quebrar(pincel, '   ', 30)).toEqual([])
  })

  it('pinta o fundo, a faixa e escreve cada linha com a cor dela', () => {
    const { pincel, escritos, retangulos } = pincelFalso()
    desenharCartao(pincel, 'story', dados)
    expect(retangulos[0]).toEqual({ cor: CORES.fundo, largura: 1080, altura: 1920 })
    expect(retangulos[1]?.cor).toBe(CORES.faixa)
    expect(pincel.textBaseline).toBe('top')
    expect(escritos.find((e) => e.texto === revistaRq.nome)?.cor).toBe(CORES.destaque)
    expect(escritos.find((e) => e.texto === 'Registro REQ/2026.00042')?.fonte).toMatch(/^700 /)
  })

  it('nome do arquivo sem barra', () => {
    expect(nomeDoArquivo('REQ/2026.00042', 'quadrado')).toBe('cartao-REQ-2026.00042-post.png')
    expect(nomeDoArquivo('REQ/2026.00042', 'story')).toBe('cartao-REQ-2026.00042-story.png')
  })
})

// ---------- tela ----------
const ID = '00000000-0000-4000-8000-0000000000d1'
const SUFIXO = '2026.00042'
const dia = '2026-12-13T15:00:00.000Z'
const revista = { sigla: 'RQ', nome: revistaRq.nome }
const AUTORA = 'Ana Autora Fictícia'

const manuscrito = (meuPapel: string, registro: string | null = SUFIXO) => ({
  id: ID, titulo: dados.titulo, revista, etapa: registro ? 'publicado' : 'aceito', etapaDesde: dia, prazoEm: null, versaoAtual: 1, atualizadoEm: dia,
  meuPapel, rascunho: null, cienciaDadosPublicosEm: dia, versoes: [{ numero: 1, criadaEm: dia }], eventos: [], registro,
})
const publicacao = (mudar: object = {}) => ({
  registro: `REQ/${SUFIXO}`, sufixo: SUFIXO, titulo: dados.titulo, autores: [{ nome: AUTORA, afiliacao: null, orcid: null, correspondente: true }], revista,
  resumoSimples: dados.resumoSimples, publicadaEm: dia, situacao: 'normal', versao: 1, versaoAtual: 1, retratacao: null, retirada: null, resumo: null,
  palavrasChave: [], licenca: 'CC-BY-4.0', doi: null, secoes: [], versoes: [{ numero: 1, publicadaEm: dia, nota: null }], endereco: dados.endereco, ...mudar,
})

function abrir(papel = 'autor', registro: string | null = SUFIXO, pub: object = publicacao()) {
  simularApi({ 'GET /api/eu': logado(membro), [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito(papel, registro) }, [`GET /api/publicacoes/${SUFIXO}`]: { corpo: pub } })
  emRota(`/m/${ID}/cartao`)
}

// O jsdom não desenha: o canvas recebe o pincel falso e o toBlob devolve uma imagem de mentira.
function canvasFalso(imagem: Blob | null = new Blob(['png'], { type: 'image/png' })) {
  const falso = pincelFalso()
  const contexto = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(falso.pincel as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((retorno) => retorno(imagem))
  const baixados: string[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    baixados.push(this.download)
  })
  const criarUrl = vi.fn(() => 'blob:cartao')
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: vi.fn() }))
  return { ...falso, contexto, baixados, criarUrl }
}

describe('tela do cartão de divulgação', () => {
  it('o autor da publicação vê o link na página do manuscrito; o editor não', async () => {
    simularApi({ 'GET /api/eu': logado(membro), [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('autor') } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Cartão de divulgação' })).toHaveAttribute('href', `/m/${ID}/cartao`)
  })

  it('o editor não vê o link', async () => {
    simularApi({ 'GET /api/eu': logado(membro), [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('editor') } })
    emRota(`/m/${ID}`)
    await screen.findByRole('link', { name: 'Corrigir a publicação' })
    expect(screen.queryByRole('link', { name: 'Cartão de divulgação' })).not.toBeInTheDocument()
  })

  it('mostra as duas prévias, sem nome de autor, e baixa o post e o story', async () => {
    const falso = canvasFalso()
    abrir()
    expect(await screen.findByRole('img', { name: `Prévia do post quadrado: ${dados.titulo}` })).toHaveAttribute('width', '1080')
    expect(screen.getByRole('img', { name: `Prévia do story: ${dados.titulo}` })).toHaveAttribute('height', '1920')
    // O canvas aparece antes do useEffect desenhar: espera o desenho dos dois formatos antes de conferir o texto.
    await waitFor(() => expect(falso.escritos.filter((e) => e.texto.includes('Registro REQ/2026.00042')).length).toBeGreaterThanOrEqual(2))
    expect(falso.escritos.some((e) => e.texto.includes(AUTORA))).toBe(false)
    clicar('Baixar post quadrado')
    clicar('Baixar story')
    await waitFor(() => expect(falso.baixados).toEqual(['cartao-REQ-2026.00042-post.png', 'cartao-REQ-2026.00042-story.png']))
    expect(falso.criarUrl).toHaveBeenCalledTimes(2)
  })

  it('quando o navegador não desenha, mostra o erro e tenta de novo', async () => {
    const falso = canvasFalso()
    falso.contexto.mockReturnValue(null)
    abrir()
    expect(await screen.findAllByText(MENSAGEM_FALHA_CARTAO)).toHaveLength(2)
    falso.contexto.mockReturnValue(falso.pincel as unknown as CanvasRenderingContext2D)
    fireEvent.click(screen.getAllByRole('button', { name: 'Tentar de novo' })[0] as HTMLElement)
    expect(await screen.findByRole('button', { name: 'Baixar post quadrado' })).toBeInTheDocument()
  })

  it('quando a imagem não sai, mostra o erro', async () => {
    const falso = canvasFalso(null)
    abrir()
    clicar(await screen.findByRole('button', { name: 'Baixar story' }).then((b) => b.textContent ?? ''))
    expect(await screen.findByText(MENSAGEM_FALHA_CARTAO)).toBeInTheDocument()
    expect(falso.baixados).toEqual([])
  })

  it('publicação retirada ou retratada não tem cartão', async () => {
    canvasFalso()
    abrir('autor', SUFIXO, publicacao({ situacao: 'retratada', retratacao: { em: dia, motivo: 'Dados fictícios inconsistentes' } }))
    expect(await screen.findByText(MENSAGEM_SEM_CARTAO)).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it.each([['editor', SUFIXO], ['autor', null]])('papel %s com registro %s vê a tela de sem acesso', async (papel, registro) => {
    canvasFalso()
    abrir(papel, registro)
    expect(await screen.findByText('Você não tem acesso a esta página.')).toBeInTheDocument()
  })
})
