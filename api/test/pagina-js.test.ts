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
