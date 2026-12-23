// Esquemas das rotas de manuscritos (RF-001, RF-002, RF-003, RF-005, RF-006; FL-001, FL-002), usados pela API e pelo app.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { id } from './contas.ts'
import { licenca, sigla } from './revistas.ts'

// Seções do texto, adaptadas do modelo de artigo do rede-social-eq (src/artigo.ts, MODELO_PADRAO).
// Título e resumo saem das seções e viram dados de publicação do manuscrito.
export const MODELO_SECOES = [
  { chave: 'introducao', titulo: 'Introdução' },
  { chave: 'metodos', titulo: 'Materiais e métodos' },
  { chave: 'resultados', titulo: 'Resultado experimental' },
  { chave: 'conclusao', titulo: 'Conclusão' },
  { chave: 'revisao', titulo: 'Revisão bibliográfica' },
  { chave: 'agradecimentos', titulo: 'Agradecimentos' },
] as const
export const MAX_SECAO = 20000
export const MAX_RESUMO_SIMPLES = 600
export const PALAVRAS_MINIMO = 3
export const PALAVRAS_MAXIMO = 6
export const MAX_AUTORES = 30

export const chaveSecao = z.enum(MODELO_SECOES.map((s) => s.chave) as [string, ...string[]])
export const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/

export const textoOpcional = (maximo: number, erro: (tamanho: number) => string) =>
  z
    .string()
    .trim()
    .max(maximo, { error: (problema) => erro(typeof problema.input === 'string' ? problema.input.length : maximo) })
    .transform((t) => (t === '' ? null : t))
    .nullable()

export const titulo = z.string().trim().min(1, { error: 'Escreva o título.' }).max(300, { error: 'Use no máximo 300 caracteres no título.' })

export const autorRascunho = objetoEstrito({
  nome: z.string().trim().min(2, { error: 'Escreva o nome de cada autor.' }).max(120, { error: 'Nome de autor longo demais.' }),
  afiliacao: textoOpcional(200, () => 'Use no máximo 200 caracteres na afiliação.'),
  orcid: z
    .string()
    .trim()
    .toUpperCase()
    .refine((o) => o === '' || ORCID.test(o), { error: 'O ORCID tem o formato 0000-0000-0000-0000.' })
    .transform((o) => (o === '' ? null : o))
    .nullable(),
  // A pessoa que submete fica ligada à própria conta e é a autora correspondente (contato editorial).
  eu: z.boolean(),
})

export const secaoRascunho = objetoEstrito({
  chave: chaveSecao,
  texto: z.string().max(MAX_SECAO, { error: `Use no máximo ${MAX_SECAO} caracteres por seção.` }),
})

// O rascunho aceita campos vazios; a lista do que falta só é cobrada no envio.
export const rascunho = objetoEstrito({
  titulo,
  resumo: textoOpcional(3000, () => 'Use no máximo 3000 caracteres no resumo.'),
  palavrasChave: z
    .array(z.string().trim().min(1).max(60, { error: 'Use no máximo 60 caracteres por palavra-chave.' }))
    .max(PALAVRAS_MAXIMO, { error: 'Use de 3 a 6 palavras-chave.' }),
  licenca,
  declaracaoConflito: textoOpcional(1000, () => 'Use no máximo 1000 caracteres na declaração de conflito.'),
  resumoSimples: textoOpcional(
    MAX_RESUMO_SIMPLES,
    (n) => `O resumo em linguagem simples tem ${n} caracteres. O limite é ${MAX_RESUMO_SIMPLES}.`,
  ),
  secoes: z.array(secaoRascunho).max(MODELO_SECOES.length),
  autores: z
    .array(autorRascunho)
    .max(MAX_AUTORES, { error: `Use no máximo ${MAX_AUTORES} autores.` })
    .refine((lista) => lista.filter((a) => a.eu).length <= 1, { error: 'Só uma pessoa da lista pode ser você.' }),
})

export const pedidoNovoManuscrito = objetoEstrito({ sigla, titulo })
// RF-002: sem a confirmação marcada não há envio.
export const pedidoSubmeter = objetoEstrito({
  cienciaDadosPublicos: z.literal(true, { error: 'Marque a confirmação do aviso de dados públicos.' }),
})

export type Rascunho = z.infer<typeof rascunho>
type Opcional = string | null | undefined
// O mínimo que a conferência lê: serve ao rascunho do formulário e ao gravado no banco.
interface ParaConferir {
  titulo: Opcional
  resumo: Opcional
  palavrasChave: string[]
  declaracaoConflito: Opcional
  resumoSimples: Opcional
  secoes: { chave: string; texto: string }[]
  autores: { nome: string; afiliacao: Opcional; eu: boolean }[]
}

const vazio = (t: Opcional) => !t || t.trim() === ''

// Campos de publicação e seções em branco, na ordem dos passos.
function camposEmBranco(r: ParaConferir): string[] {
  const campos: [string, boolean][] = [
    ['título', vazio(r.titulo)],
    ['resumo', vazio(r.resumo)],
    ['palavras-chave', r.palavrasChave.length === 0],
    ['autores', r.autores.length === 0],
    ...r.autores.map((a): [string, boolean] => [`afiliação de ${a.nome}`, vazio(a.afiliacao)]),
    ['declaração de conflito de interesses', vazio(r.declaracaoConflito)],
    ['resumo em linguagem simples', vazio(r.resumoSimples)],
    ...MODELO_SECOES.map((m): [string, boolean] => [m.titulo, vazio(r.secoes.find((s) => s.chave === m.chave)?.texto)]),
  ]
  return campos.filter(([, falta]) => falta).map(([nome]) => nome)
}

// O que falta para enviar (RF-001): devolve as mensagens a mostrar, na ordem dos passos.
export function faltasParaEnviar(r: ParaConferir): string[] {
  const faltas = camposEmBranco(r)
  const mensagens = faltas.length > 0 ? [`Faltam preencher: ${faltas.join(', ')}. Complete para enviar.`] : []
  const palavras = r.palavrasChave.length
  if (palavras > 0 && (palavras < PALAVRAS_MINIMO || palavras > PALAVRAS_MAXIMO)) mensagens.push('Use de 3 a 6 palavras-chave.')
  if (r.autores.length > 0 && !r.autores.some((a) => a.eu)) mensagens.push('Inclua você na lista de autores, como autor correspondente.')
  return mensagens
}

export const etapas = [
  'rascunho', 'submetido', 'triagem', 'em_revisao', 'decisao_editor', 'revisao_autor', 'aceito', 'recusado', 'publicado',
] as const
export const etapa = z.enum(etapas)
export const papelNoManuscrito = z.enum(['autor', 'editor', 'revisor'])
export const papelAtor = z.enum(['autor', 'editor', 'revisor', 'admin', 'sistema'])

// Lista fechada dos tipos de evento: a mesma da migração 0012, que um teste confere.
export const tiposEvento = [
  'submetido', 'ciencia_dados_publicos',
  'recebido_pelo_editor', 'recusado_na_triagem', 'enviado_para_revisao', 'revisor_convidado', 'convite_aceito',
  'convite_recusado', 'convite_cancelado', 'convite_vencido', 'prazo_prorrogado', 'revisor_dispensado',
  'parecer_entregue', 'decisao_editor', 'editor_trocado',
  'reenviado', 'nova_versao_conferida',
  'publicado', 'correcao_publicada', 'retratado', 'correcao_autoria_pedida',
  'retirada_pedida', 'retirada_manifestacao', 'retirada_pronta_para_decisao', 'retirada_aceita', 'retirada_recusada',
  'retirada_prazo_vencido',
] as const
export const tipoEvento = z.enum(tiposEvento)

const data = z.iso.datetime()

// Evento da linha do tempo (RF-005): data, papel de quem fez e motivo. Nunca leva id, nome ou e-mail de
// quem fez (RF-006): o revisor aparece só como "Revisor N".
export const evento = z.object({
  id: z.string(),
  tipo: tipoEvento,
  papel: papelAtor,
  numeroRevisor: z.int().nullable(),
  versao: z.int().nullable(),
  rodada: z.int().nullable(),
  motivo: z.string().nullable(),
  em: data,
})

export const revistaDoManuscrito = z.object({ sigla: z.string(), nome: z.string() })

export const manuscritoResumo = z.object({
  id,
  titulo: z.string(),
  revista: revistaDoManuscrito,
  etapa,
  etapaDesde: data,
  prazoEm: data.nullable(),
  versaoAtual: z.int(),
  atualizadoEm: data,
})

export const secao = z.object({ chave: z.string(), titulo: z.string(), texto: z.string() })
export const autorVersao = z.object({ nome: z.string(), afiliacao: z.string().nullable(), orcid: z.string().nullable(), correspondente: z.boolean() })

// Resposta sem transformações: o que está gravado no rascunho, com as seções na ordem do modelo.
export const rascunhoSalvo = z.object({
  titulo: z.string(),
  resumo: z.string().nullable(),
  palavrasChave: z.array(z.string()),
  licenca: z.string(),
  declaracaoConflito: z.string().nullable(),
  resumoSimples: z.string().nullable(),
  secoes: z.array(secao),
  autores: z.array(z.object({ nome: z.string(), afiliacao: z.string().nullable(), orcid: z.string().nullable(), eu: z.boolean() })),
})

export const manuscrito = manuscritoResumo.extend({
  meuPapel: papelNoManuscrito,
  // O texto em edição é só de quem escreve: editor e revisor leem as versões enviadas.
  rascunho: rascunhoSalvo.nullable(),
  cienciaDadosPublicosEm: data.nullable(),
  versoes: z.array(z.object({ numero: z.int(), criadaEm: data })),
  eventos: z.array(evento),
  // Sufixo do registro (2026.00042) depois de publicado: a página pública fica em /REQ/2026.00042 (RF-020).
  registro: z.string().nullable().default(null),
  // Pergunta de transparência ao autor, em Publicado ou Recusado, enquanto ninguém respondeu (PRD seção 2).
  perguntarTransparencia: z.boolean().default(false),
})

export const versao = z.object({
  numero: z.int(),
  titulo: z.string(),
  resumo: z.string().nullable(),
  palavrasChave: z.array(z.string()),
  licenca: z.string(),
  declaracaoConflito: z.string().nullable(),
  resumoSimples: z.string().nullable(),
  secoes: z.array(secao),
  autores: z.array(autorVersao),
  resumoMudancas: z.string().nullable(),
  hashSha256: z.string(),
  criadaEm: data,
})

export type Etapa = z.infer<typeof etapa>
export type Evento = z.infer<typeof evento>
export type ManuscritoResumo = z.infer<typeof manuscritoResumo>
export type Manuscrito = z.infer<typeof manuscrito>
export type Versao = z.infer<typeof versao>
export type RascunhoSalvo = z.infer<typeof rascunhoSalvo>
