// @vitest-environment jsdom
/// <reference lib="dom" />
// Script da página do registro (RF-021, RF-024): botões aparecem só com script, copiar avisa quando dá certo e,
// quando não dá, seleciona o texto; compartilhar usa o menu do aparelho e, sem ele, copia o endereço.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { JS } from '../src/publico/recursos.ts'

const PAGINA = `<p id="cit-abnt">FICTÍCIA, Ana. Título.</p><button data-copiar="cit-abnt" data-mensagem="Citação copiada." hidden>Copiar</button>
<span id="endereco">https://app.teste/REQ/2026.00042</span><button id="compartilhar" data-titulo="Título fictício" hidden>Compartilhar</button>
<p id="aviso"></p>`

const rodar = () => new Function(JS)() as unknown
const esperar = () => new Promise((r) => setTimeout(r, 0))
const botao = (seletor: string) => document.querySelector<HTMLButtonElement>(seletor) ?? document.createElement('button')
const aviso = () => document.getElementById('aviso')?.textContent

beforeEach(() => {
  document.body.innerHTML = PAGINA
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
})

describe('copiar a citação', () => {
  it('mostra o botão, copia o texto e avisa', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    rodar()
    expect(botao('[data-copiar]').hidden).toBe(false)
    botao('[data-copiar]').click()
    await esperar()
    expect(writeText).toHaveBeenCalledWith('FICTÍCIA, Ana. Título.')
    expect(aviso()).toBe('Citação copiada.')
  })

  it('quando a cópia falha, seleciona o texto e explica', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('negado')) }, configurable: true })
    rodar()
    botao('[data-copiar]').click()
    await esperar()
    expect(aviso()).toBe('Não deu para copiar. O texto está selecionado; use Ctrl+C.')
    expect(window.getSelection()?.toString()).toBe('FICTÍCIA, Ana. Título.')
  })

  it('sem área de transferência, também seleciona e explica', () => {
    rodar()
    botao('[data-copiar]').click()
    expect(aviso()).toBe('Não deu para copiar. O texto está selecionado; use Ctrl+C.')
  })
})

describe('compartilhar', () => {
  it('usa o menu do aparelho quando existe', async () => {
    const share = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    rodar()
    expect(botao('#compartilhar').hidden).toBe(false)
    botao('#compartilhar').click()
    await esperar()
    expect(share).toHaveBeenCalledWith({ title: 'Título fictício', url: 'https://app.teste/REQ/2026.00042' })
  })

  it('sem o menu, copia o endereço e avisa', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    rodar()
    botao('#compartilhar').click()
    await esperar()
    expect(writeText).toHaveBeenCalledWith('https://app.teste/REQ/2026.00042')
    expect(aviso()).toBe('Link copiado.')
  })
})

// Métricas sem cookie (ADR-008): o script só manda o registro, o formato e o canal.
describe('contagem de cópias e compartilhamentos', () => {
  const COM_REGISTRO = `<p id="cit-apa">FICTÍCIA, A. Título.</p><button data-copiar="cit-apa" data-mensagem="Citação copiada." data-registro="2026.00042" data-formato="apa" hidden>Copiar</button>
<span id="endereco">https://app.teste/REQ/2026.00042</span><button id="compartilhar" data-titulo="Título fictício" data-registro="2026.00042" hidden>Compartilhar</button>
<p id="aviso"></p>`
  const corpos = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)) as unknown)

  beforeEach(() => {
    document.body.innerHTML = COM_REGISTRO
  })

  it('copiar a citação conta o formato; cópia que falha não conta', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetch)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true })
    rodar()
    botao('[data-copiar]').click()
    await esperar()
    expect(fetch).toHaveBeenCalledWith('/api/publico/metricas', expect.objectContaining({ method: 'POST', keepalive: true }))
    expect(corpos(fetch)).toEqual([{ evento: 'citacao_copiada', registro: '2026.00042', detalhe: 'apa' }])

    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('negado')) }, configurable: true })
    botao('[data-copiar]').click()
    await esperar()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('compartilhar pelo menu conta "menu"; pelo copiar, "copiar"; cancelar o menu não conta', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('sem rede')))
    vi.stubGlobal('fetch', fetch)
    let cancelar = false
    Object.defineProperty(navigator, 'share', { value: vi.fn(() => (cancelar ? Promise.reject(new Error('cancelado')) : Promise.resolve())), configurable: true })
    rodar()
    botao('#compartilhar').click()
    await esperar()
    cancelar = true
    botao('#compartilhar').click()
    await esperar()
    expect(corpos(fetch)).toEqual([{ evento: 'link_compartilhado', registro: '2026.00042', detalhe: 'menu' }])

    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true })
    document.body.innerHTML = COM_REGISTRO
    rodar()
    botao('#compartilhar').click()
    await esperar()
    expect(corpos(fetch).at(-1)).toEqual({ evento: 'link_compartilhado', registro: '2026.00042', detalhe: 'copiar' })
  })
})
