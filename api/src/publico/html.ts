// Peças comuns das páginas públicas montadas no servidor (ADR-002): escape, esqueleto do documento e textos curtos.
// Todo texto que vem do banco passa por escapar(); nenhuma página tem estilo ou script dentro do HTML (CSP do Caddy).

const ENTIDADES = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
])

export const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => ENTIDADES.get(c) ?? c)

// Marca de texto já escapado, para compor pedaços sem escapar duas vezes.
export interface Html {
  readonly html: string
}
export const html = (texto: string): Html => ({ html: texto })

// Modelo de texto que escapa cada valor, a menos que ele já seja Html; listas são juntadas sem separador.
type Valor = string | number | Html | null | undefined | false | readonly Valor[]
function emHtml(valor: Valor): string {
  if (valor === null || valor === undefined || valor === false) return ''
  if (Array.isArray(valor)) return valor.map(emHtml).join('')
  if (typeof valor === 'object' && 'html' in valor) return valor.html
  return escapar(String(valor))
}
export function h(partes: TemplateStringsArray, ...valores: Valor[]): Html {
  return html(partes.reduce((acc, parte, i) => acc + emHtml(valores.at(i - 1)) + parte))
}

// Parágrafos de um texto com quebras de linha, como o autor escreveu.
export const paragrafos = (texto: string) =>
  texto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p !== '')
    .map((p) => h`<p>${p}</p>`)

// Licença Creative Commons: rótulo e endereço oficial (CC-BY-NC-SA-4.0 vira "CC BY-NC-SA 4.0").
export function licencaLegivel(licenca: string) {
  if (licenca === 'CC0-1.0') return { rotulo: 'CC0 1.0', endereco: 'https://creativecommons.org/publicdomain/zero/1.0/' }
  const partes = /^CC-([A-Z-]+)-(\d\.\d)$/.exec(licenca)
  if (!partes) return { rotulo: licenca, endereco: null }
  const [, tipo = '', versao = ''] = partes
  return { rotulo: `CC ${tipo} ${versao}`, endereco: `https://creativecommons.org/licenses/${tipo.toLowerCase()}/${versao}/` }
}

// Resumo curto para descrição e prévia em rede social: corta na última palavra antes do limite.
export function cortar(texto: string, limite = 300) {
  const limpo = texto.replace(/\s+/g, ' ').trim()
  if (limpo.length <= limite) return limpo
  const corte = limpo.slice(0, limite - 1)
  return `${corte.slice(0, corte.lastIndexOf(' ') > 0 ? corte.lastIndexOf(' ') : corte.length)}…`
}

interface Documento {
  titulo: string
  cabeca?: Html
  corpo: Html
}

export function documento({ titulo, cabeca, corpo }: Documento) {
  return `<!doctype html>${h`<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titulo}</title>${cabeca}<link rel="stylesheet" href="/api/publico/pagina.css"><script src="/api/publico/pagina.js" defer></script></head><body><header class="topo"><a href="/">Publicações científicas</a></header><main>${corpo}</main></body></html>`.html}\n`
}

export function paginaDeErro(titulo: string, mensagem: string) {
  return documento({ titulo, cabeca: h`<meta name="robots" content="noindex">`, corpo: h`<h1>${titulo}</h1><p>${mensagem}</p>` })
}
