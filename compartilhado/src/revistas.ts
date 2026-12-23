// Esquemas das rotas de revistas (RF-034, FL-014), usados pela API e pelo app.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { email, id } from './contas.ts'

export const SIGLA = /^[A-Z0-9]{2,12}$/
export const sigla = z
  .string()
  .trim()
  .toUpperCase()
  .regex(SIGLA, { error: 'Use de 2 a 12 letras sem acento ou números, sem espaço.' })

// Licenças Creative Commons que a revista pode escolher como padrão; CC BY 4.0 é a padrão (P6).
export const licencas = ['CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-NC-4.0', 'CC-BY-NC-SA-4.0', 'CC-BY-ND-4.0', 'CC-BY-NC-ND-4.0', 'CC0-1.0'] as const
export const licenca = z.enum(licencas)
export const LICENCA_PADRAO = 'CC-BY-4.0'

const dias = z.int({ error: 'Use um número inteiro de dias.' }).min(1, { error: 'Use pelo menos 1 dia.' }).max(365, { error: 'Use no máximo 365 dias.' })
// Prazos padrão aprovados (P8): triagem 7, aceite do convite 5, parecer 21 e resposta do autor 30 dias.
export const prazos = z.object({ triagem: dias, aceite: dias, parecer: dias, respostaAutor: dias })
export const PRAZOS_PADRAO = { triagem: 7, aceite: 5, parecer: 21, respostaAutor: 30 } as const

const textoOpcional = (maximo: number) =>
  z
    .string()
    .trim()
    .max(maximo, { error: `Use no máximo ${maximo} caracteres.` })
    .transform((t) => (t === '' ? null : t))
    .nullable()

export const dadosRevista = objetoEstrito({
  nome: z.string().trim().min(2, { error: 'Escreva o nome da revista.' }).max(200, { error: 'Use no máximo 200 caracteres.' }),
  descricao: textoOpcional(2000),
  area: textoOpcional(120),
  licencaPadrao: licenca,
  prazos: objetoEstrito(prazos.shape),
})
export const editores = z
  .array(id)
  .min(1, { error: 'Escolha pelo menos um editor.' })
  .max(20, { error: 'Escolha no máximo 20 editores.' })

export const pedidoCriarRevista = dadosRevista.extend({ sigla, editores })
export const pedidoEditarRevista = dadosRevista
// Quem sai da lista de editores com manuscritos em andamento precisa de alguém que assuma (RF-034).
export const pedidoEditores = objetoEstrito({
  editores,
  substitutos: z.array(objetoEstrito({ sai: id, assume: id })).max(20).default([]),
})

export const situacaoRevista = z.enum(['ativa', 'encerrada'])
export const pessoaResumo = z.object({ id, nome: z.string() })

export const revista = z.object({
  id,
  sigla: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  area: z.string().nullable(),
  licencaPadrao: z.string(),
  prazos,
  situacao: situacaoRevista,
  encerradaEm: z.iso.datetime().nullable(),
  editores: z.array(pessoaResumo),
  publicacoes: z.int(),
  manuscritosEmAndamento: z.int(),
  // Se quem pediu é editor desta revista: o app mostra a gestão de revisores e autores convidados.
  souEditor: z.boolean(),
})

export const papelNaRevista = z.enum(['revisor', 'autor'])
export const membroRevista = z.object({ usuarioId: id, nome: z.string(), email: z.string(), papel: papelNaRevista, adicionadoEm: z.iso.datetime() })
export const pedidoMembroRevista = objetoEstrito({ email, papel: papelNaRevista })

export type Revista = z.infer<typeof revista>
export type MembroRevista = z.infer<typeof membroRevista>
export type Prazos = z.infer<typeof prazos>
