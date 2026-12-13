// Cartão de divulgação (RF-025; FL-004): a imagem com título, resumo em linguagem simples, revista e registro,
// em post quadrado (1080 × 1080) e story (1080 × 1920). O desenho é feito no navegador, num canvas; nenhum dado
// pessoal entra no cartão (sem autores). O texto nunca fica menor que MENOR_CORPO px, para ser legível a 1080 px:
// quando não cabe, ele é cortado com reticências.

export const FORMATOS = {
  quadrado: { nome: 'post quadrado', largura: 1080, altura: 1080, margem: 80, titulo: { maior: 72, linhas: 4 }, resumo: { maior: 40 } },
  story: { nome: 'story', largura: 1080, altura: 1920, margem: 96, titulo: { maior: 84, linhas: 6 }, resumo: { maior: 46 } },
} as const
export type Formato = keyof typeof FORMATOS
// Sem índice por variável: cada formato pelo nome.
export const medidas = (formato: Formato) => (formato === 'quadrado' ? FORMATOS.quadrado : FORMATOS.story)

export const MENOR_TITULO = 48
export const MENOR_CORPO = 32
const TAMANHO_REVISTA = 36
const TAMANHO_REGISTRO = 40
const TAMANHO_ENDERECO = 32
const ENTRELINHA = 1.3
const PASSO = 4
const RETICENCIAS = '…'
const FAMILIA = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

// Fundo azul escuro e texto claro: contraste acima de 12:1, bem além do 4,5:1 do WCAG AA.
export const CORES = { fundo: '#0f2747', faixa: '#3b82f6', texto: '#ffffff', destaque: '#bfdbfe' } as const

export interface DadosCartao {
  titulo: string
  resumoSimples: string | null
  revista: string
  registro: string
  endereco: string
}

// O que o desenho usa do CanvasRenderingContext2D; os testes passam um falso com a mesma forma.
export interface Pincel {
  font: string
  fillStyle: string | CanvasGradient | CanvasPattern
  textBaseline: CanvasTextBaseline
  fillRect(x: number, y: number, largura: number, altura: number): void
  fillText(texto: string, x: number, y: number): void
  measureText(texto: string): { width: number }
}

export interface Linha {
  texto: string
  x: number
  y: number
  tamanho: number
  negrito: boolean
  cor: string
}

const fonte = (tamanho: number, negrito: boolean) => `${negrito ? '700' : '400'} ${tamanho}px ${FAMILIA}`

// Palavra maior que a linha é partida em pedaços que cabem.
function partir(pincel: Pincel, palavra: string, largura: number): string[] {
  const pedacos: string[] = []
  let atual = ''
  for (const letra of palavra) {
    if (atual !== '' && pincel.measureText(atual + letra).width > largura) {
      pedacos.push(atual)
      atual = letra
    } else atual += letra
  }
  return atual === '' ? pedacos : [...pedacos, atual]
}

// Quebra gulosa por palavras, com a fonte já posta no pincel.
export function quebrar(pincel: Pincel, texto: string, largura: number): string[] {
  const linhas: string[] = []
  let atual = ''
  for (const palavra of texto.split(/\s+/).filter((p) => p !== '')) {
    const junto = atual === '' ? palavra : `${atual} ${palavra}`
    if (pincel.measureText(junto).width <= largura) {
      atual = junto
      continue
    }
    if (atual !== '') linhas.push(atual)
    const pedacos = partir(pincel, palavra, largura)
    atual = pedacos.pop() ?? ''
    linhas.push(...pedacos)
  }
  return atual === '' ? linhas : [...linhas, atual]
}

// Corta na última linha que cabe e põe reticências sem passar da largura.
function cortar(pincel: Pincel, linhas: string[], maximo: number, largura: number): string[] {
  if (linhas.length <= maximo) return linhas
  const ficam = linhas.slice(0, Math.max(maximo, 1))
  let ultima = ficam.at(-1) ?? ''
  while (ultima !== '' && pincel.measureText(ultima + RETICENCIAS).width > largura) ultima = ultima.slice(0, -1).trimEnd()
  ficam[ficam.length - 1] = ultima + RETICENCIAS
  return ficam
}

interface Bloco {
  linhas: string[]
  tamanho: number
}

// Do maior tamanho ao menor, o primeiro em que o texto cabe; no menor, corta o que sobra.
function ajustar(pincel: Pincel, texto: string, opcoes: { maior: number; menor: number; largura: number; negrito: boolean; cabe: (tamanho: number) => number }): Bloco {
  for (let tamanho = opcoes.maior; tamanho >= opcoes.menor; tamanho -= PASSO) {
    pincel.font = fonte(tamanho, opcoes.negrito)
    const linhas = quebrar(pincel, texto, opcoes.largura)
    if (linhas.length <= opcoes.cabe(tamanho)) return { linhas, tamanho }
  }
  pincel.font = fonte(opcoes.menor, opcoes.negrito)
  return { linhas: cortar(pincel, quebrar(pincel, texto, opcoes.largura), opcoes.cabe(opcoes.menor), opcoes.largura), tamanho: opcoes.menor }
}

const alturaLinha = (tamanho: number) => Math.round(tamanho * ENTRELINHA)

// Posição de cada linha do cartão, de cima para baixo: revista, título, resumo; registro e endereço no rodapé.
export function linhasDoCartao(pincel: Pincel, formato: Formato, dados: DadosCartao): Linha[] {
  const f = medidas(formato)
  const largura = f.largura - 2 * f.margem
  const saida: Linha[] = []
  let y = f.margem + 24
  const por = (bloco: Bloco, negrito: boolean, cor: string, espacoDepois: number) => {
    for (const texto of bloco.linhas) {
      saida.push({ texto, x: f.margem, y, tamanho: bloco.tamanho, negrito, cor })
      y += alturaLinha(bloco.tamanho)
    }
    y += espacoDepois
  }

  pincel.font = fonte(TAMANHO_REVISTA, true)
  por({ linhas: cortar(pincel, quebrar(pincel, dados.revista, largura), 2, largura), tamanho: TAMANHO_REVISTA }, true, CORES.destaque, 40)
  por(ajustar(pincel, dados.titulo, { maior: f.titulo.maior, menor: MENOR_TITULO, largura, negrito: true, cabe: () => f.titulo.linhas }), true, CORES.texto, 48)

  const topoRodape = f.altura - f.margem - alturaLinha(TAMANHO_REGISTRO) - alturaLinha(TAMANHO_ENDERECO)
  if (dados.resumoSimples) {
    const disponivel = topoRodape - 40 - y
    const cabe = (tamanho: number) => Math.floor(disponivel / alturaLinha(tamanho))
    if (cabe(MENOR_CORPO) > 0) por(ajustar(pincel, dados.resumoSimples, { maior: f.resumo.maior, menor: MENOR_CORPO, largura, negrito: false, cabe }), false, CORES.texto, 0)
  }

  y = topoRodape
  por({ linhas: [`Registro ${dados.registro}`], tamanho: TAMANHO_REGISTRO }, true, CORES.texto, 0)
  pincel.font = fonte(TAMANHO_ENDERECO, false)
  por({ linhas: cortar(pincel, partir(pincel, dados.endereco, largura), 1, largura), tamanho: TAMANHO_ENDERECO }, false, CORES.destaque, 0)
  return saida
}

export function desenharCartao(pincel: Pincel, formato: Formato, dados: DadosCartao) {
  const f = medidas(formato)
  const linhas = linhasDoCartao(pincel, formato, dados)
  pincel.fillStyle = CORES.fundo
  pincel.fillRect(0, 0, f.largura, f.altura)
  pincel.fillStyle = CORES.faixa
  pincel.fillRect(0, 0, f.largura, 16)
  pincel.textBaseline = 'top'
  for (const l of linhas) {
    pincel.font = fonte(l.tamanho, l.negrito)
    pincel.fillStyle = l.cor
    pincel.fillText(l.texto, l.x, l.y)
  }
}

// Nome do arquivo baixado, sem barra: cartao-REQ-2026.00042-story.png.
export const nomeDoArquivo = (registro: string, formato: Formato) => `cartao-${registro.replaceAll('/', '-')}-${formato === 'quadrado' ? 'post' : 'story'}.png`
