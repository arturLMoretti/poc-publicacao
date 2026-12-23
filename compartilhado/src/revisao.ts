// Esquemas da revisão (RF-007 a RF-012, RF-016; FL-006, FL-007, FL-008, FL-011, FL-012), usados pela API e pelo app.
// O autor nunca recebe id, nome, e-mail ou nota confidencial de revisor (RF-006): os esquemas do autor não têm esses campos.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { id } from './contas.ts'
import { chaveSecao, manuscritoResumo, MODELO_SECOES, textoOpcional } from './manuscritos.ts'
import { prazos } from './revistas.ts'

const data = z.iso.datetime()

export const recomendacoes = ['aceitar', 'revisao_menor', 'revisao_maior', 'recusar'] as const
export const recomendacao = z.enum(recomendacoes)
export const ROTULO_RECOMENDACAO = new Map<Recomendacao, string>([
  ['aceitar', 'Aceitar'],
  ['revisao_menor', 'Revisão menor'],
  ['revisao_maior', 'Revisão maior'],
  ['recusar', 'Recusar'],
])

export const tiposPonto = ['maior', 'menor', 'duvida', 'elogio'] as const
export const tipoPonto = z.enum(tiposPonto)
// Marca do revisor da rodada anterior em cada ponto dele, na nova rodada (RF-015).
export const marcas = ['atendido', 'parcial', 'nao_atendido'] as const
export const marca = z.enum(marcas)
export const atendimento = z.object({ rotulo: z.string(), marca })
export const situacaoConvite = z.enum(['pendente', 'aceito', 'recusado', 'cancelado'])
export const alertaConflito = z.enum(['mesma_afiliacao', 'coautoria_anterior', 'ambos'])

const motivo = (vazio: string) =>
  z.string().trim().min(1, { error: vazio }).max(500, { error: 'Use no máximo 500 caracteres no motivo.' })

// ---------- triagem (RF-007) ----------
export const pedidoTriagem = z.discriminatedUnion('acao', [
  objetoEstrito({ acao: z.literal('receber') }),
  objetoEstrito({ acao: z.literal('recusar'), motivo: motivo('Escreva o motivo da recusa. O autor vai ler esse texto.') }),
])

// ---------- painel do editor (RF-016) ----------
export const itemPainel = manuscritoResumo.extend({ souAutor: z.boolean() })
export const painel = z.object({
  revista: z.object({ sigla: z.string(), nome: z.string(), prazos }),
  manuscritos: z.array(itemPainel),
})

// ---------- convidar revisores (RF-008) ----------
export const candidato = z.object({
  id,
  nome: z.string(),
  afiliacao: z.string().nullable(),
  bloqueio: z.enum(['autor', 'ja_convidado']).nullable(),
  alerta: alertaConflito.nullable(),
})
export const buscaCandidatos = z.object({ busca: z.string().trim().max(120).default('') })
export const pedidoConviteRevisao = objetoEstrito({ revisorId: id })

// ---------- pontos presos ao trecho (RF-011) ----------
export const ponto = z.object({
  rotulo: z.string(),
  numeroRevisor: z.int(),
  numero: z.int(),
  tipo: tipoPonto,
  secao: z.string(),
  trecho: z.string(),
  texto: z.string(),
  versao: z.int(),
})
export const pedidoPonto = objetoEstrito({
  tipo: tipoPonto,
  secao: chaveSecao,
  trecho: z.string().trim().min(1, { error: 'Selecione ou escreva o trecho do texto.' }).max(2000, { error: 'Use um trecho de até 2000 caracteres.' }),
  texto: z.string().trim().min(1, { error: 'Escreva o ponto.' }).max(5000, { error: 'Use no máximo 5000 caracteres no ponto.' }),
})

// ---------- parecer (RF-010) ----------
export const pedidoParecer = objetoEstrito({
  resumoTrabalho: textoOpcional(5000, (n) => `O resumo do trabalho tem ${n} caracteres. O limite é 5000.`),
  pontosMaiores: textoOpcional(10000, (n) => `Os pontos maiores têm ${n} caracteres. O limite é 10000.`),
  pontosMenores: textoOpcional(10000, (n) => `Os pontos menores têm ${n} caracteres. O limite é 10000.`),
  pontosFortes: textoOpcional(5000, (n) => `Os pontos fortes têm ${n} caracteres. O limite é 5000.`),
  recomendacao: recomendacao.nullable(),
  notaEditor: textoOpcional(5000, (n) => `A nota ao editor tem ${n} caracteres. O limite é 5000.`),
})

const camposParecer = {
  resumoTrabalho: z.string().nullable(),
  pontosMaiores: z.string().nullable(),
  pontosMenores: z.string().nullable(),
  pontosFortes: z.string().nullable(),
  recomendacao: recomendacao.nullable(),
}

// O que o revisor vê do próprio parecer, nota confidencial incluída.
// ---------- roteiro de revisão por seção (RF-026; FL-012, FL-014) ----------
// O admin escreve, para cada seção do modelo, o que o revisor deve verificar; o revisor vê ao lado da seção.
export const MAX_ORIENTACAO = 2000
export const orientacaoSecao = z.object({ secao: chaveSecao, orientacao: z.string() })
export const roteiro = z.array(orientacaoSecao)
// Orientação vazia tira a seção do roteiro.
export const pedidoRoteiro = objetoEstrito({
  secoes: z
    .array(
      objetoEstrito({
        secao: chaveSecao,
        orientacao: z.string().trim().max(MAX_ORIENTACAO, { error: `Use no máximo ${MAX_ORIENTACAO} caracteres em cada seção.` }),
      }),
    )
    .max(MODELO_SECOES.length)
    .refine((lista) => new Set(lista.map((s) => s.secao)).size === lista.length, { error: 'Cada seção aparece uma vez só.' }),
})

export const meuParecer = z.object({
  ...camposParecer,
  notaEditor: z.string().nullable(),
  situacao: z.enum(['rascunho', 'entregue']),
  entregueEm: data.nullable(),
  salvoEm: data.nullable(),
  numeroRevisor: z.int(),
  versao: z.int(),
  prazoParecerEm: data.nullable(),
  manuscrito: z.object({ id, titulo: z.string() }),
  pontos: z.array(ponto),
  roteiro: roteiro.default([]),
})

// Parecer liberado ao autor depois da decisão: sem nome, sem id e sem nota confidencial.
export const parecerLiberado = z.object({ numeroRevisor: z.int(), ...camposParecer, pontos: z.array(ponto), atendimentos: z.array(atendimento).default([]) })

// ---------- convite, visto pelo revisor (RF-009) ----------
export const meuConvite = z.object({
  id,
  manuscrito: z.object({ id, titulo: z.string(), resumo: z.string().nullable() }),
  revista: z.object({ sigla: z.string(), nome: z.string() }),
  situacao: situacaoConvite,
  prazoAceiteEm: data.nullable(),
  prazoParecerEm: data.nullable(),
  parecer: z.enum(['rascunho', 'entregue']).nullable(),
})
export const pedidoResposta = z.discriminatedUnion('aceitar', [
  objetoEstrito({
    aceitar: z.literal(true),
    temConflito: z.boolean({ error: 'Declare se você tem conflito de interesses.' }),
    descricaoConflito: textoOpcional(1000, () => 'Use no máximo 1000 caracteres na descrição do conflito.').optional(),
  }),
  objetoEstrito({ aceitar: z.literal(false), motivo: motivo('Diga em poucas palavras por que recusa. Só o editor lê.') }),
]).refine((r) => !r.aceitar || !r.temConflito || Boolean(r.descricaoConflito), {
  error: 'Descreva o conflito de interesses.',
  path: ['descricaoConflito'],
})

// ---------- revisão, vista pelo editor (RF-008, RF-012) ----------
export const parecerEntregue = parecerLiberado.extend({ notaEditor: z.string().nullable(), entregueEm: data })
export const conviteEditor = z.object({
  id,
  revisor: z.object({ id, nome: z.string() }),
  numeroRevisor: z.int().nullable(),
  situacao: situacaoConvite,
  alerta: alertaConflito.nullable(),
  prazoAceiteEm: data.nullable(),
  prazoParecerEm: data.nullable(),
  respondidoEm: data.nullable(),
  temConflito: z.boolean().nullable(),
  descricaoConflito: z.string().nullable(),
  motivoRecusa: z.string().nullable(),
  parecer: parecerEntregue.nullable(),
})
export const revisaoEditor = z.object({
  rodada: z.object({ numero: z.int(), versao: z.int(), decisao: recomendacao.nullable() }).nullable(),
  convites: z.array(conviteEditor),
})

// ---------- decisão (RF-012) ----------
export const pedidoDecisao = objetoEstrito({
  decisao: recomendacao,
  mensagem: z.string().trim().min(1, { error: 'Escreva a mensagem ao autor.' }).max(5000, { error: 'Use no máximo 5000 caracteres na mensagem.' }),
})
export const rodadaDecidida = z.object({
  numero: z.int(),
  versao: z.int(),
  decisao: recomendacao,
  mensagem: z.string(),
  decididaEm: data,
  pareceres: z.array(parecerLiberado),
})

export type Recomendacao = z.infer<typeof recomendacao>
export type TipoPonto = z.infer<typeof tipoPonto>
export type Painel = z.infer<typeof painel>
export type Candidato = z.infer<typeof candidato>
export type Ponto = z.infer<typeof ponto>
export type MeuParecer = z.infer<typeof meuParecer>
export type ParecerLiberado = z.infer<typeof parecerLiberado>
export type MeuConvite = z.infer<typeof meuConvite>
export type ConviteEditor = z.infer<typeof conviteEditor>
export type RevisaoEditor = z.infer<typeof revisaoEditor>
export type RodadaDecidida = z.infer<typeof rodadaDecidida>

export const rotuloPonto = (numeroRevisor: number, numero: number) => `R${numeroRevisor}.${numero}`
export type OrientacaoSecao = z.infer<typeof orientacaoSecao>
export type PedidoRoteiro = z.output<typeof pedidoRoteiro>
