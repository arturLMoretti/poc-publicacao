// Meus dados (RF-029 a RF-032; FL-017, FL-018): o que a plataforma guarda do titular, corrigir, exportar e excluir.
// Os esquemas valem para a API e o app. Nada aqui traz dado de outra pessoa além do nome dos coautores da própria autoria.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { nome, pedidoSenhaAtual } from './contas.ts'
import { autorRascunho, etapa } from './manuscritos.ts'
import { revistaPublica, situacaoPublicacao, sufixoRegistro } from './publicacoes.ts'

const data = z.iso.datetime()

export const perfil = z.object({
  nome: z.string(),
  email: z.string(),
  afiliacao: z.string().nullable(),
  orcid: z.string().nullable(),
  papel: z.enum(['membro', 'admin']),
  criadaEm: data,
})

// RF-030: o perfil se corrige a qualquer momento; a autoria de manuscrito não publicado segue o perfil.
export const pedidoPerfil = objetoEstrito({ nome, afiliacao: autorRascunho.shape.afiliacao, orcid: autorRascunho.shape.orcid })

export const autoria = z.object({
  manuscritoId: z.uuid(),
  titulo: z.string(),
  revista: revistaPublica,
  etapa,
  // Só nas publicadas: o registro e a situação da publicação.
  registro: sufixoRegistro.nullable(),
  situacaoPublicacao: situacaoPublicacao.nullable(),
  // Nome, afiliação e ORCID como estão na lista de autores do manuscrito; nulo para o coautor que o autor não ligou à conta.
  comoAutor: z.object({ nome: z.string(), afiliacao: z.string().nullable(), orcid: z.string().nullable() }).nullable(),
})

export const revisaoFeita = z.object({
  titulo: z.string(),
  revista: revistaPublica,
  rodada: z.int(),
  situacao: z.enum(['pendente', 'aceito', 'recusado', 'cancelado']),
  parecerEntregueEm: data.nullable(),
  recomendacao: z.string().nullable(),
})

export const declaracaoConflito = z.object({
  titulo: z.string(),
  revista: revistaPublica,
  temConflito: z.boolean(),
  descricao: z.string().nullable(),
  declaradaEm: data,
})

export const meusDados = z.object({
  perfil,
  editorDe: z.array(revistaPublica),
  autorias: z.array(autoria),
  revisoes: z.array(revisaoFeita),
  declaracoes: z.array(declaracaoConflito),
})

// RF-030, critério 2: depois de publicada, a autoria se corrige por pedido ao editor, que publica a correção (RF-023).
export const pedidoCorrecaoAutoria = objetoEstrito({
  registro: sufixoRegistro,
  descricao: z.string().trim().min(10, { error: 'Diga o que precisa mudar na autoria.' }).max(2000, { error: 'Use no máximo 2000 caracteres.' }),
})

// RF-031: um pedido por vez; o arquivo fica pronto em até 24 horas e sai 7 dias depois.
export const situacaoExportacao = z.enum(['pedida', 'pronta', 'falhou'])
export const exportacao = z.object({
  situacao: situacaoExportacao.nullable(),
  pedidaEm: data.nullable(),
  prontaEm: data.nullable(),
  expiraEm: data.nullable(),
})
export const DIAS_EXPORTACAO = 7

// AM-006: baixar o arquivo e excluir a conta pedem a senha atual.
export const pedidoBaixarExportacao = pedidoSenhaAtual
export const pedidoExcluirConta = pedidoSenhaAtual.extend({
  confirmo: z.literal(true, { error: 'Marque a confirmação: esta ação não pode ser desfeita.' }),
})

// Textos do FL-017 e do FL-018.
// RF-032: o parecer entregue de quem excluiu a conta continua, sem nome.
export const REVISOR_REMOVIDO = 'Revisor removido'
export const MENSAGEM_SEM_AUTORIAS = 'Você ainda não tem autorias nem revisões.'
export const MENSAGEM_EXPORTACAO_PEDIDA = 'Pedido recebido. Avisamos em Atividade quando o arquivo estiver pronto, em até 24 horas.'
export const MENSAGEM_EXPORTACAO_EM_PREPARO = 'Você já tem uma exportação em preparo. Avisamos quando ficar pronta.'
export const MENSAGEM_EXPORTACAO_PRONTA = 'Seus dados estão prontos para baixar.'
export const MENSAGEM_EXPORTACAO_FALHOU = 'Não conseguimos gerar o arquivo. Tente de novo.'
export const EXPLICACAO_EXCLUSAO =
  "Ao excluir a conta, apagamos seu perfil, seus rascunhos e os manuscritos não publicados. Pareceres que você entregou ficam como 'Revisor removido', sem seu nome. Artigos já publicados continuam no ar com seu nome."
export const MENSAGEM_FALHA_EXCLUSAO = 'Não conseguimos excluir a conta. Nada foi apagado; tente de novo.'
export const mensagemTemPublicacoes = (n: number) =>
  `Você é autor de ${n} ${n === 1 ? 'publicação' : 'publicações'}. ${n === 1 ? 'Ela continua publicada' : 'Elas continuam publicadas'} depois da exclusão. Para tirá-${n === 1 ? 'la' : 'las'} do ar, peça a retirada antes de excluir.`
export const mensagemCorrecaoPedida = (titulo: string) =>
  `Pedido de correção enviado ao editor de '${titulo}'. A mudança entra como correção da publicação.`

export type Perfil = z.infer<typeof perfil>
export type MeusDados = z.infer<typeof meusDados>
export type Autoria = z.infer<typeof autoria>
export type Exportacao = z.infer<typeof exportacao>
