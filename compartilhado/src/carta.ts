// Segunda rodada (RF-013, RF-014, RF-015, RF-027; FL-003, FL-013), usada pela API e pelo app: a carta de resposta
// do autor, as cinco checagens da carta e a conferência da nova versão pelo revisor. As checagens são funções puras
// para o app mostrar os avisos enquanto o autor escreve e a API conferir de novo no envio.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { chaveSecao, rascunho, rascunhoSalvo, secao } from './manuscritos.ts'
import { atendimento, marca, marcas, meuParecer, ponto, recomendacao, rotuloPonto } from './revisao.ts'

const data = z.iso.datetime()

export const acoesResposta = ['alterei', 'discordo', 'esclareci'] as const
export const acaoResposta = z.enum(acoesResposta)
export const ROTULO_ACAO = new Map<AcaoResposta, string>([
  ['alterei', 'Alterei'],
  ['discordo', 'Discordo'],
  ['esclareci', 'Esclareci'],
])
export const ROTULO = /R\d+\.\d+/g
export const MAX_RESUMO_MUDANCAS = 5000

const vazioVira = (t: string) => (t === '' ? null : t)

// Resposta a um ponto. Em "alterei", o autor aponta a seção e o trecho da nova versão.
export const pedidoResposta = objetoEstrito({
  ponto: z.string().regex(/^R\d+\.\d+$/),
  acao: acaoResposta,
  texto: z.string().trim().max(5000, { error: 'Use no máximo 5000 caracteres na resposta.' }).transform(vazioVira).nullable(),
  secao: chaveSecao.nullable(),
  trecho: z.string().trim().max(2000, { error: 'Use um trecho de até 2000 caracteres.' }).transform(vazioVira).nullable(),
})

// O texto da nova versão (os autores e a licença ficam como na versão enviada) e as respostas, guardados juntos.
export const pedidoCarta = objetoEstrito({
  texto: rascunho.omit({ licenca: true, autores: true }),
  respostas: z.array(pedidoResposta).max(500),
}).superRefine((c, ctx) => {
  c.respostas.forEach((r, i) => {
    if (r.acao === 'discordo' && !r.texto) ctx.addIssue({ code: 'custom', path: ['respostas', i, 'texto'], message: `Explique por que você discorda de ${r.ponto}.` })
    if (r.acao === 'alterei' && (!r.secao || !r.trecho)) {
      ctx.addIssue({ code: 'custom', path: ['respostas', i, 'trecho'], message: `Escolha a seção e o trecho da nova versão que você alterou em ${r.ponto}.` })
    }
  })
})

export const pedidoReenvio = objetoEstrito({
  resumoMudancas: z
    .string()
    .trim()
    .min(1, { error: 'Escreva o resumo das mudanças para enviar a nova versão.' })
    .max(MAX_RESUMO_MUDANCAS, { error: `Use no máximo ${MAX_RESUMO_MUDANCAS} caracteres no resumo das mudanças.` }),
  confirmarAvisos: z.boolean().default(false),
})

export const resposta = z.object({ acao: acaoResposta, texto: z.string().nullable(), secao: z.string().nullable(), trecho: z.string().nullable() })

// Ponto com a posição do trecho na versão comentada, para a checagem de trechos iguais.
export const pontoDaCarta = ponto.extend({ inicio: z.int(), fim: z.int(), resposta: resposta.nullable() })

export const tiposAviso = ['alterei_sem_mudanca', 'mesmo_trecho', 'sem_resposta', 'citacao_inexistente', 'mudanca_sem_ponto'] as const
export const aviso = z.object({ tipo: z.enum(tiposAviso), mensagem: z.string(), ponto: z.string().nullable(), secao: z.string().nullable() })

// A carta em edição, vista pelo autor: decisão, prazo, o texto da nova versão e os pontos da rodada decidida.
export const cartaEmEdicao = z.object({
  rodada: z.int(),
  versao: z.int(),
  decisao: recomendacao,
  mensagem: z.string(),
  prazoRespostaEm: data.nullable(),
  texto: rascunhoSalvo.omit({ licenca: true, autores: true }),
  secoesAnteriores: z.array(secao),
  pontos: z.array(pontoDaCarta),
  rotulosAnteriores: z.array(z.string()),
  avisos: z.array(aviso),
})

// A carta enviada, para ler e exportar. Para o revisor, só os pontos dele e sem os avisos (AM-010).
export const itemCarta = ponto.extend({ resposta: resposta.nullable() })
export const cartaEnviada = z.object({
  rodada: z.int(),
  versaoAnterior: z.int(),
  versaoNova: z.int(),
  enviadaEm: data,
  resumoMudancas: z.string(),
  avisosIgnorados: z.array(z.string()),
  itens: z.array(itemCarta),
})

// ---------- conferência da nova versão pelo revisor (RF-015) ----------
export const ROTULO_MARCA = new Map<Marca, string>([
  ['atendido', 'Atendido'],
  ['parcial', 'Parcialmente atendido'],
  ['nao_atendido', 'Não atendido'],
])
export const pedidoAtendimento = objetoEstrito({ marca })

export const pontoConferido = ponto.extend({ resposta: resposta.nullable(), marca: marca.nullable(), trechoMudou: z.boolean() })
export const conferencia = z.object({
  versaoAnterior: z.int(),
  secoes: z.array(z.object({ chave: z.string(), titulo: z.string(), mudou: z.boolean() })),
  pontos: z.array(pontoConferido),
})
// O parecer do revisor com a conferência da nova versão, quando ele revisou a rodada anterior (null na primeira rodada).
export const meuParecerConferido = meuParecer.extend({ conferencia: conferencia.nullable().default(null) })

export type AcaoResposta = z.infer<typeof acaoResposta>
export type PedidoResposta = z.output<typeof pedidoResposta>
export type PontoDaCarta = z.infer<typeof pontoDaCarta>
export type Aviso = z.infer<typeof aviso>
export type CartaEmEdicao = z.infer<typeof cartaEmEdicao>
export type CartaEnviada = z.infer<typeof cartaEnviada>
export type Marca = z.infer<typeof marca>
export type Conferencia = z.infer<typeof conferencia>
export type MeuParecerConferido = z.infer<typeof meuParecerConferido>

// ---------- as cinco checagens (RF-014) ----------
type SecaoTexto = { chave: string; titulo?: string; texto: string }
type PontoChecado = { rotulo: string; secao: string; inicio: number; fim: number }
type RespostaChecada = { ponto: string; acao: AcaoResposta; texto: string | null; secao: string | null }

export interface EntradaChecagem {
  pontos: PontoChecado[]
  respostas: RespostaChecada[]
  antes: SecaoTexto[]
  depois: SecaoTexto[]
  rotulosAnteriores?: string[]
}

const tituloDe = (e: EntradaChecagem, chave: string) => e.antes.find((s) => s.chave === chave)?.titulo ?? chave

// Seções cujo texto mudou entre a versão comentada e a nova.
export function secoesAlteradas(antes: SecaoTexto[], depois: SecaoTexto[]): string[] {
  const chaves = [...new Set([...antes, ...depois].map((s) => s.chave))]
  return chaves.filter((c) => (antes.find((s) => s.chave === c)?.texto ?? '') !== (depois.find((s) => s.chave === c)?.texto ?? ''))
}

function alteradasSemMudanca(e: EntradaChecagem, mudaram: string[]): Aviso[] {
  return e.respostas
    .filter((r) => r.acao === 'alterei' && r.secao && !mudaram.includes(r.secao))
    .map((r) => ({
      tipo: 'alterei_sem_mudanca',
      mensagem: `${r.ponto} está como "alterei", mas a seção ${tituloDe(e, r.secao ?? '')} não mudou.`,
      ponto: r.ponto,
      secao: r.secao,
    }))
}

function mesmoTrecho(e: EntradaChecagem): Aviso[] {
  const acaoDe = new Map(e.respostas.map((r) => [r.ponto, r.acao]))
  const avisos: Aviso[] = []
  e.pontos.forEach((a, i) => {
    for (const b of e.pontos.slice(i + 1)) {
      const juntos = a.secao === b.secao && a.inicio < b.fim && b.inicio < a.fim
      const [x, y] = [acaoDe.get(a.rotulo), acaoDe.get(b.rotulo)]
      if (juntos && x && y && x !== y) {
        avisos.push({ tipo: 'mesmo_trecho', mensagem: `${a.rotulo} e ${b.rotulo} falam do mesmo trecho e têm respostas diferentes.`, ponto: a.rotulo, secao: a.secao })
      }
    }
  })
  return avisos
}

function semResposta(e: EntradaChecagem): Aviso[] {
  const respondidos = new Set(e.respostas.map((r) => r.ponto))
  return e.pontos
    .filter((p) => !respondidos.has(p.rotulo))
    .map((p) => ({ tipo: 'sem_resposta', mensagem: `${p.rotulo} ainda não tem resposta.`, ponto: p.rotulo, secao: p.secao }))
}

function citacoesInexistentes(e: EntradaChecagem): Aviso[] {
  const existem = new Set([...e.pontos.map((p) => p.rotulo), ...(e.rotulosAnteriores ?? [])])
  const avisos: Aviso[] = []
  const citados = new Set<string>()
  for (const r of e.respostas) {
    for (const citado of r.texto?.match(ROTULO) ?? []) {
      if (existem.has(citado) || citados.has(citado)) continue
      citados.add(citado)
      avisos.push({ tipo: 'citacao_inexistente', mensagem: `A resposta cita ${citado}, que não existe.`, ponto: r.ponto, secao: null })
    }
  }
  return avisos
}

function mudancasSemPonto(e: EntradaChecagem, mudaram: string[]): Aviso[] {
  const ligadas = new Set(e.respostas.filter((r) => r.acao === 'alterei').map((r) => r.secao))
  return mudaram
    .filter((c) => !ligadas.has(c))
    .map((c) => ({ tipo: 'mudanca_sem_ponto', mensagem: `A seção ${tituloDe(e, c)} mudou, mas nenhum ponto está ligado a essa mudança.`, ponto: null, secao: c }))
}

export function checarCarta(e: EntradaChecagem): Aviso[] {
  const mudaram = secoesAlteradas(e.antes, e.depois)
  return [...alteradasSemMudanca(e, mudaram), ...mesmoTrecho(e), ...semResposta(e), ...citacoesInexistentes(e), ...mudancasSemPonto(e, mudaram)]
}

export const textoFaltamMarcas = (n: number) => `Marque o atendimento de ${n} ${n === 1 ? 'ponto' : 'pontos'} para entregar.`
export { atendimento, marca, marcas, rotuloPonto }
