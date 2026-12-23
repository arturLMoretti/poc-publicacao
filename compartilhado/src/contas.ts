// Esquemas das rotas de conta (login, convites, troca de senha, segundo fator), usados pela API e pelo app.
import { z } from 'zod'
import { objetoEstrito } from './erros.ts'

export const SENHA_MINIMO = 12
export const SENHA_MAXIMO = 128

export const email = z.email({ error: 'Confira o e-mail.' }).trim().max(254, { error: 'E-mail longo demais.' })
export const senhaNova = z
  .string()
  .min(SENHA_MINIMO, { error: `Use pelo menos ${SENHA_MINIMO} caracteres.` })
  .max(SENHA_MAXIMO, { error: `Use no máximo ${SENHA_MAXIMO} caracteres.` })
export const nome = z.string().trim().min(2, { error: 'Escreva o nome completo.' }).max(120, { error: 'Nome longo demais.' })
export const papel = z.enum(['membro', 'admin'])
export const id = z.uuid()
// Token dos links de convite e de troca de senha: 32 bytes em base64url.
export const tokenLink = z.string().regex(/^[\w-]{43}$/)
const data = z.iso.datetime()

export const pedidoEntrar = objetoEstrito({ email, senha: z.string().min(1, { error: 'Escreva a senha.' }).max(SENHA_MAXIMO) })
export const respostaEntrar = z.object({ segundoFator: z.boolean() })
// Código de 6 dígitos do app autenticador ou um código de recuperação.
export const pedidoCodigo = objetoEstrito({ codigo: z.string().trim().min(6, { error: 'Confira o código.' }).max(20, { error: 'Confira o código.' }) })
export const pedidoSenhaAtual = objetoEstrito({ senha: z.string().min(1, { error: 'Escreva a senha.' }).max(SENHA_MAXIMO) })
export const pedidoTrocarSenha = objetoEstrito({ senhaAtual: pedidoSenhaAtual.shape.senha, senhaNova })

export const eu = z.object({
  id,
  nome: z.string(),
  email: z.string(),
  papel,
  segundoFatorAtivo: z.boolean(),
  precisaSegundoFator: z.boolean(),
})
export const segundoFatorNovo = z.object({ uri: z.string(), codigosRecuperacao: z.array(z.string()) })

export const pessoa = eu.omit({ precisaSegundoFator: true }).extend({ criadaEm: data })
export const pedidoConvite = objetoEstrito({ email, papel: papel.default('membro') })
export const convite = z.object({ id, email: z.string(), papel, expiraEm: data, criadoEm: data })
export const linkGerado = z.object({ link: z.url(), expiraEm: data })
export const conviteAberto = z.object({ email: z.string() })
export const pedidoAceitarConvite = objetoEstrito({ nome, senha: senhaNova })
export const trocaAberta = z.object({ email: z.string() })
export const pedidoNovaSenha = objetoEstrito({ senha: senhaNova })

export type Eu = z.infer<typeof eu>
export type Pessoa = z.infer<typeof pessoa>
export type Convite = z.infer<typeof convite>
export type LinkGerado = z.infer<typeof linkGerado>
