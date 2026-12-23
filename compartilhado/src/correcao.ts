// Correção e retratação de uma publicação (RF-023; FL-010), usadas pela API, pelas páginas públicas e pelo app.
// A correção é uma versão publicada nova, com a nota do que mudou; a retratação mantém a página com aviso e motivo.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'
import { autorRascunho, MAX_AUTORES, MODELO_SECOES, rascunho } from './manuscritos.ts'
import { dataCurta } from './publicacoes.ts'

export const MAX_MOTIVO = 2000

export const textoObrigatorio = (vazio: string, rotulo: string) =>
  z
    .string()
    .trim()
    .min(1, { error: vazio })
    .max(MAX_MOTIVO, { error: `Use no máximo ${MAX_MOTIVO} caracteres ${rotulo}.` })

export const autorCorrigido = autorRascunho.omit({ eu: true }).extend({ correspondente: z.boolean() })

// O editor manda o conteúdo inteiro da nova versão, já preenchido com a versão atual, e a nota.
export const entradaCorrecao = rascunho
  .pick({ titulo: true, resumo: true, palavrasChave: true, resumoSimples: true, secoes: true })
  .extend({
    nota: textoObrigatorio('Escreva o que mudou nesta correção. A nota fica visível na página.', 'na nota'),
    autores: z
      .array(autorCorrigido)
      .min(1, { error: 'A publicação precisa de ao menos um autor.' })
      .max(MAX_AUTORES, { error: `Use no máximo ${MAX_AUTORES} autores.` })
      .refine((lista) => lista.filter((a) => a.correspondente).length <= 1, { error: 'Só um autor pode ser o correspondente.' }),
  })

export const entradaRetratacao = objetoEstrito({ motivo: textoObrigatorio('Escreva o motivo da retratação.', 'no motivo') })

export type EntradaCorrecao = z.infer<typeof entradaCorrecao>

// Seções na ordem do modelo, com o título de cada uma, como a versão publicada guarda.
export function secoesDoModelo(secoes: { chave: string; texto: string }[]) {
  return MODELO_SECOES.map((m) => ({ chave: m.chave, titulo: m.titulo, texto: secoes.find((s) => s.chave === m.chave)?.texto ?? '' }))
}

// Termina a frase com ponto, sem dobrar a pontuação que a pessoa já escreveu.
export const frase = (texto: string) => (/[.!?]$/.test(texto.trim()) ? texto.trim() : `${texto.trim()}.`)

export const notaDaCorrecao = (publicadaEm: string, nota: string) => `Versão corrigida em ${dataCurta(publicadaEm)}: ${frase(nota)}`
export const avisoDeRetratacao = (o: { em: string; motivo: string }) => `Esta publicação foi retratada em ${dataCurta(o.em)}. Motivo: ${frase(o.motivo)}`
export const avisoDeRetirada = (o: { em: string; motivo: string }) => `Retirado a pedido do autor em ${dataCurta(o.em)}. Motivo: ${frase(o.motivo)}`
export const confirmarRetratacao = (titulo: string) => `Retratar '${titulo}'? A página continua no ar com o aviso e o motivo antes do texto.`
