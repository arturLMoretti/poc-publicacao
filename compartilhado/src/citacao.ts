// Como citar (RF-021): ABNT, APA, BibTeX e RIS, sem dependência. O mesmo arquivo serve à página do registro,
// montada no servidor, e ao app (TRD §2).
import { diaDaPublicacao } from './publicacoes.ts'

export interface ParaCitar {
  registro: string
  titulo: string
  autores: { nome: string }[]
  revista: { nome: string }
  publicadaEm: string
  endereco: string
  doi: string | null
  resumo?: string | null
  palavrasChave?: string[]
}

// Partículas ficam com o prenome na ABNT ("SILVA, João da") e saem das iniciais na APA.
const PARTICULAS = new Set(['da', 'das', 'de', 'do', 'dos', 'e', 'van', 'von', 'del', 'di', 'du', 'la', 'le'])
// Indicam parentesco e acompanham o último sobrenome ("SILVA NETO, João").
const PARENTESCO = new Set(['filho', 'filha', 'neto', 'neta', 'júnior', 'junior', 'jr.', 'sobrinho', 'sobrinha'])

export function partesDoNome(nome: string) {
  const palavras = nome.trim().split(/\s+/)
  const ultima = palavras.at(-1) ?? ''
  const fim = palavras.length > 2 && PARENTESCO.has(ultima.toLowerCase()) ? 2 : 1
  return { prenomes: palavras.slice(0, -fim), sobrenome: palavras.slice(-fim).join(' ') }
}

const nomeAbnt = (nome: string) => {
  const { prenomes, sobrenome } = partesDoNome(nome)
  return prenomes.length > 0 ? `${sobrenome.toLocaleUpperCase('pt-BR')}, ${prenomes.join(' ')}` : sobrenome.toLocaleUpperCase('pt-BR')
}

const nomeApa = (nome: string) => {
  const { prenomes, sobrenome } = partesDoNome(nome)
  const iniciais = prenomes.filter((p) => !PARTICULAS.has(p.toLowerCase())).map((p) => `${p.charAt(0).toLocaleUpperCase('pt-BR')}.`)
  return iniciais.length > 0 ? `${sobrenome}, ${iniciais.join(' ')}` : sobrenome
}

const comPonto = (t: string) => (/[.?!]$/.test(t) ? t : `${t}.`)
const MESES_ABNT = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.']

// ABNT NBR 6023: até três autores, todos; mais de três, o primeiro seguido de "et al.".
export function citacaoAbnt(p: ParaCitar, acesso: Date = new Date()) {
  const nomes = p.autores.length > 3 ? `${nomeAbnt(p.autores[0]?.nome ?? '')} et al` : p.autores.map((a) => nomeAbnt(a.nome)).join('; ')
  const { ano } = diaDaPublicacao(p.publicadaEm)
  const hoje = diaDaPublicacao(acesso.toISOString())
  const doi = p.doi ? ` DOI: ${p.doi}.` : ''
  return `${comPonto(nomes)} ${comPonto(p.titulo)} ${p.revista.nome}, ${ano}. Registro: ${p.registro}.${doi} Disponível em: ${p.endereco}. Acesso em: ${hoje.dia} ${MESES_ABNT[hoje.mes - 1] ?? ''} ${hoje.ano}.`
}

// APA 7: até 20 autores, separados por vírgula, com "&" antes do último.
export function citacaoApa(p: ParaCitar) {
  const nomes = p.autores.map((a) => nomeApa(a.nome))
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')}, & ${nomes.at(-1) ?? ''}` : (nomes[0] ?? '')
  const { ano } = diaDaPublicacao(p.publicadaEm)
  const fim = p.doi ? `https://doi.org/${p.doi}` : p.endereco
  return `${lista} (${ano}). ${comPonto(p.titulo)} ${p.revista.nome}. ${p.registro}. ${fim}`
}

// Escapa o que o BibTeX trata como comando ou grupo.
const bib = (t: string) => t.replace(/[\\{}]/g, (c) => `\\${c}`).replace(/[%&$#_]/g, (c) => `\\${c}`)
export const chaveBibtex = (registro: string) => registro.replace(/[^A-Za-z0-9]/g, '')

export function bibtex(p: ParaCitar) {
  const { ano } = diaDaPublicacao(p.publicadaEm)
  const campos: [string, string | null][] = [
    ['title', p.titulo],
    ['author', p.autores.map((a) => { const { prenomes, sobrenome } = partesDoNome(a.nome); return prenomes.length > 0 ? `${sobrenome}, ${prenomes.join(' ')}` : sobrenome }).join(' and ')],
    ['journal', p.revista.nome],
    ['year', String(ano)],
    ['note', `Registro ${p.registro}`],
    ['doi', p.doi],
    ['url', p.endereco],
    ['abstract', p.resumo ?? null],
    ['keywords', p.palavrasChave && p.palavrasChave.length > 0 ? p.palavrasChave.join(', ') : null],
  ]
  const linhas = campos.filter((c): c is [string, string] => c[1] !== null).map(([k, v]) => `  ${k} = {${bib(v)}}`)
  return `@article{${chaveBibtex(p.registro)},\n${linhas.join(',\n')}\n}\n`
}

// RIS: uma etiqueta por linha; quebras de linha do resumo viram espaço para não abrir etiqueta falsa.
const ris = (t: string) => t.replace(/\s*\n\s*/g, ' ')

export function arquivoRis(p: ParaCitar) {
  const { ano, mes, dia } = diaDaPublicacao(p.publicadaEm)
  const doisDigitos = (n: number) => String(n).padStart(2, '0')
  const linhas: [string, string | null | undefined][] = [
    ['TY', 'JOUR'],
    ['TI', p.titulo],
    ...p.autores.map((a): [string, string] => { const { prenomes, sobrenome } = partesDoNome(a.nome); return ['AU', prenomes.length > 0 ? `${sobrenome}, ${prenomes.join(' ')}` : sobrenome] }),
    ['JO', p.revista.nome],
    ['PY', String(ano)],
    ['DA', `${ano}/${doisDigitos(mes)}/${doisDigitos(dia)}`],
    ['AN', p.registro],
    ['DO', p.doi],
    ['UR', p.endereco],
    ['AB', p.resumo],
    ...(p.palavrasChave ?? []).map((k): [string, string] => ['KW', k]),
    ['ER', ''],
  ]
  return `${linhas
    .filter((l): l is [string, string] => typeof l[1] === 'string')
    .map(([k, v]) => `${k}  - ${ris(v)}`)
    .join('\r\n')}\r\n`
}
