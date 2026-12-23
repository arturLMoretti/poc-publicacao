import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { codigosErro, mensagensErro, objetoEstrito, respostaErro } from '../src/erros.ts'
import { rascunho } from '../src/manuscritos.ts'
import { pedidoExcluirConta } from '../src/meus-dados.ts'

describe('respostaErro', () => {
  it('todo código tem mensagem em português', () => {
    // eslint-disable-next-line security/detect-object-injection -- codigo vem da lista fechada codigosErro
    for (const codigo of codigosErro) expect(mensagensErro[codigo].length).toBeGreaterThan(5)
  })

  it('aceita a lista de campos e recusa código desconhecido', () => {
    expect(respostaErro.safeParse({ codigo: 'entrada_invalida', mensagem: 'x', campos: [{ campo: 'titulo', mensagem: 'y' }] }).success).toBe(true)
    expect(respostaErro.safeParse({ codigo: 'outro', mensagem: 'x' }).success).toBe(false)
  })
})

describe('objetoEstrito (AM-012)', () => {
  const mensagens = (r: { error?: z.ZodError }) => r.error?.issues.map((i) => [i.path.join('.'), i.message])

  it('recusa campo desconhecido e diz qual é', () => {
    const esquema = objetoEstrito({ nome: z.string() })
    expect(esquema.safeParse({ nome: 'Ana' }).success).toBe(true)
    expect(mensagens(esquema.safeParse({ nome: 'Ana', papel: 'admin', outro: 1 }))).toEqual([['', 'Campo não aceito: papel, outro.']])
  })

  it('os outros erros seguem com a mensagem do próprio campo', () => {
    const esquema = objetoEstrito({ nome: z.string().min(2, { error: 'Escreva o nome.' }) })
    expect(mensagens(esquema.safeParse({ nome: 'A' }))).toEqual([['nome', 'Escreva o nome.']])
  })

  it('continua estrito no que é montado a partir dele e nos objetos de dentro', () => {
    expect(pedidoExcluirConta.safeParse({ senha: 'x', confirmo: true, papel: 'admin' }).success).toBe(false)
    const autor = { nome: 'Ana Fictícia', afiliacao: '', orcid: '', eu: true, papel: 'admin' }
    const r = rascunho.safeParse({ titulo: 'T', resumo: '', palavrasChave: [], licenca: 'CC-BY-4.0', declaracaoConflito: '', resumoSimples: '', secoes: [], autores: [autor] })
    expect(mensagens(r)).toEqual([['autores.0', 'Campo não aceito: papel.']])
  })
})
