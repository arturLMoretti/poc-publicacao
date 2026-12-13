// Esquemas e regras da publicação e do registro (RF-018 a RF-022, RF-024, RF-028; FL-009, FL-015, FL-016),
// usados pela API, pelas páginas públicas e pelo app.
import { z } from 'zod'
import { autorVersao, secao } from './manuscritos.ts'

const data = z.iso.datetime()

// Registro REQ/ANO.NNNNN (RF-019). O sufixo ANO.NNNNN é opaco e vira, sem mudança, o sufixo do DOI (ADR-005).
export const PREFIXO_REGISTRO = 'REQ'
export const SUFIXO_REGISTRO = /^(\d{4})\.(\d{5})$/
export const sufixoRegistro = z.string().regex(SUFIXO_REGISTRO, { error: 'Confira o registro, como 2026.00042.' })

export const sufixoDe = (ano: number, numero: number) => `${ano}.${String(numero).padStart(5, '0')}`
export const codigoDe = (sufixo: string) => `${PREFIXO_REGISTRO}/${sufixo}`
// Endereço permanente da página do registro, relativo à origem da plataforma.
export const caminhoDoRegistro = (sufixo: string) => `/${PREFIXO_REGISTRO}/${sufixo}`
export const caminhoDaRevista = (sigla: string) => `/revista/${encodeURIComponent(sigla)}`

// Data da publicação no fuso da plataforma (São Paulo): é a que vai na citação e no depósito.
export function diaDaPublicacao(iso: string) {
  const [ano = '', mes = '', dia = ''] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso)).split('-')
  return { ano: Number(ano), mes: Number(mes), dia: Number(dia) }
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export function dataPorExtenso(iso: string) {
  const { ano, mes, dia } = diaDaPublicacao(iso)
  return `${dia} de ${MESES[mes - 1] ?? ''} de ${ano}`
}

// DD/MM/AAAA no fuso da plataforma, como os avisos de retirada e retratação pedem (FL-005, FL-010).
export function dataCurta(iso: string) {
  const { ano, mes, dia } = diaDaPublicacao(iso)
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${dois(dia)}/${dois(mes)}/${ano}`
}

// Página de uma versão anterior: /REQ/2026.00042.v1 (RF-023; FL-010).
export const caminhoDaVersao = (sufixo: string, numero: number) => `${caminhoDoRegistro(sufixo)}.v${numero}`

// ---------- conferência dos metadados do depósito (RF-019; FL-009) ----------
type Opcional = string | null | undefined
interface ParaPublicar {
  titulo: Opcional
  resumo: Opcional
  licenca: Opcional
  autores: { nome: string; afiliacao: Opcional; orcid: Opcional }[]
}

const vazio = (t: Opcional) => !t || t.trim() === ''

// Campos que o depósito de DOI exige e que vêm da versão aceita. Data, revista e endereço nascem na publicação.
export function faltasParaPublicar(v: ParaPublicar): string[] {
  const campos: [string, boolean][] = [
    ['título', vazio(v.titulo)],
    ['resumo', vazio(v.resumo)],
    ['licença', vazio(v.licenca)],
    ['autores', v.autores.length === 0],
    ...v.autores.map((a): [string, boolean] => [`afiliação de ${a.nome}`, vazio(a.afiliacao)]),
  ]
  return campos.filter(([, falta]) => falta).map(([nome]) => nome)
}

export const mensagemFaltas = (faltas: string[]) => `Para publicar, falta: ${faltas.join(', ')}.`

// O ORCID ajuda no depósito, mas a falta dele não impede a publicação (FL-009).
export const autoresSemOrcid = (v: ParaPublicar) => v.autores.filter((a) => vazio(a.orcid)).length
export function mensagemSemOrcid(n: number) {
  if (n === 0) return null
  return `${n} ${n === 1 ? 'autor' : 'autores'} sem ORCID. Dá para publicar; o ORCID ajuda no depósito de DOI depois.`
}

// ---------- respostas ----------
export const situacaoPublicacao = z.enum(['normal', 'corrigida', 'retratada', 'retirada'])
export const revistaPublica = z.object({ sigla: z.string(), nome: z.string() })

// O que aparece na lista do início e na página da revista: título, autores, revista e registro (RF-018, RF-028).
export const publicacaoResumo = z.object({
  registro: z.string(),
  sufixo: z.string(),
  titulo: z.string(),
  autores: z.array(autorVersao),
  revista: revistaPublica,
  resumoSimples: z.string().nullable(),
  publicadaEm: data,
  situacao: situacaoPublicacao,
})

export const paginaPublicacoes = z.object({ itens: z.array(publicacaoResumo), proxima: z.int().nullable() })

export const versaoPublicada = z.object({ numero: z.int(), publicadaEm: data, nota: z.string().nullable() })
// Retratação (RF-023) e retirada aceita (RF-033): a data e o motivo aparecem na página, antes do texto.
export const ocorrencia = z.object({ em: data, motivo: z.string() })

// Tudo o que a página do registro mostra (RF-020). O texto some só depois de uma retirada aceita (RF-033).
// versao é a versão mostrada; versaoAtual, a mais nova. As duas só diferem na página de uma versão anterior.
export const publicacao = publicacaoResumo.extend({
  versao: z.int(),
  versaoAtual: z.int(),
  retratacao: ocorrencia.nullable(),
  retirada: ocorrencia.nullable(),
  resumo: z.string().nullable(),
  palavrasChave: z.array(z.string()),
  licenca: z.string(),
  doi: z.string().nullable(),
  secoes: z.array(secao).nullable(),
  versoes: z.array(versaoPublicada),
  endereco: z.string(),
})

// Conteúdo que o depósito de DOI pede, uma linha por publicação (RF-019, RF-022).
export const metadadosDeposito = z.object({
  registro: z.string(),
  sufixo: z.string(),
  doi: z.string().nullable(),
  titulo: z.string(),
  autores: z.array(autorVersao.omit({ correspondente: true })),
  dataPublicacao: z.iso.date(),
  revista: z.string(),
  licenca: z.string(),
  resumo: z.string().nullable(),
  palavrasChave: z.array(z.string()),
  versao: z.int(),
  endereco: z.string(),
})

export type PublicacaoResumo = z.infer<typeof publicacaoResumo>
export type Publicacao = z.infer<typeof publicacao>
export type MetadadosDeposito = z.infer<typeof metadadosDeposito>
