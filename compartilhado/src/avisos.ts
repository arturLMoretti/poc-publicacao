// Avisos do sino (RF-017; FL-002, FL-007, FL-011): o que pede ação de alguém e os lembretes de prazo.
import { z } from 'zod'
import { id } from './contas.ts'
import { objetoEstrito } from './erros.ts'

export const MAX_AVISOS = 50

export const aviso = z.object({
  id,
  tipo: z.string(),
  texto: z.string(),
  // Caminho do próprio app; o banco confere que começa com /.
  link: z.string().nullable(),
  lido: z.boolean(),
  criadoEm: z.iso.datetime(),
})
export type Aviso = z.infer<typeof aviso>

export const listaAvisos = z.object({ avisos: z.array(aviso), naoLidos: z.number().int().min(0) })
export type ListaAvisos = z.infer<typeof listaAvisos>

export const contagemAvisos = listaAvisos.pick({ naoLidos: true })

// Marca como lidos os avisos da lista ou, com todos, os que a pessoa ainda não leu.
export const marcarLidos = z.union([
  objetoEstrito({ ids: z.array(id).min(1).max(MAX_AVISOS) }),
  objetoEstrito({ todos: z.literal(true) }),
])

// Texto dos lembretes 2 dias antes do prazo (FL-002 e FL-012). Se a rotina perdeu um dia, o lembrete sai na véspera.
export function textoDoLembrete(acao: string, titulo: string, dias: number): string {
  if (dias <= 1) return `Falta 1 dia para o prazo de ${acao} em "${titulo}".`
  return `Faltam ${dias} dias para o prazo de ${acao} em "${titulo}".`
}

export function textoDoLembreteDeParecer(titulo: string, dias: number): string {
  return dias <= 1 ? `Falta 1 dia para entregar o parecer de '${titulo}'.` : `Faltam ${dias} dias para entregar o parecer de '${titulo}'.`
}
