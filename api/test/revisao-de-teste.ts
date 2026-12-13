// Cenário de revisão compartilhado pelos testes de revisão e da segunda rodada: revista com editor, autor e dois
// revisores, o manuscrito enviado e as ações de convidar, aceitar e entregar o parecer.
import { expect } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { type adminLogado, type bancoDeTeste, type bancoDono, pedidoDe, pessoaLogada, revistaDeTeste } from './ajudantes.ts'
import { manuscritoEnviado } from './manuscrito-de-teste.ts'

export interface Ambiente {
  app: FastifyInstance
  banco: ReturnType<typeof bancoDeTeste>
  dono: ReturnType<typeof bancoDono>
  admin: Awaited<ReturnType<typeof adminLogado>>
  pedir: ReturnType<typeof pedidoDe>
}

// O ambiente só existe depois do beforeAll de cada arquivo, por isso chega por uma função.
export function ajudantesDeRevisao(ambiente: () => Ambiente) {
  const pedir: Ambiente['pedir'] = (...args) => ambiente().pedir(...args)
  const membro = (segundoFator = true) => pessoaLogada(ambiente().app, ambiente().banco, segundoFator)
  type Pessoa = Awaited<ReturnType<typeof membro>>
  const mensagens = (r: { json: () => unknown }) => ((r.json() as { campos?: { mensagem: string }[] }).campos ?? []).map((c) => c.mensagem)
  const etapaDe = async (id: string) => (await ambiente().dono.selectFrom('manuscritos').select('etapa').where('id', '=', id).executeTakeFirstOrThrow()).etapa
  const avisosDe = (usuarioId: string) => ambiente().dono.selectFrom('avisos').select(['tipo', 'texto', 'link']).where('usuario_id', '=', usuarioId).orderBy('created_at').execute()

  async function darNome(p: Pessoa, nome: string, afiliacao: string | null = null) {
    await ambiente().dono.updateTable('usuarios').set({ nome, afiliacao }).where('id', '=', p.id).execute()
  }

  async function cenario({ receber = true } = {}) {
    const editor = await membro()
    const autor = await membro(false)
    const r1 = await membro(false)
    const r2 = await membro(false)
    await darNome(r1, 'Rita Revisora Sigilosa')
    await darNome(r2, 'Rui Revisor Discreto')
    const revista = await revistaDeTeste(ambiente().app, ambiente().admin.cookie, [editor.id])
    for (const r of [r1, r2]) {
      const adicionado = await pedir(editor.cookie, 'POST', `/api/revistas/${revista.sigla}/membros`, { email: r.email, papel: 'revisor' })
      expect(adicionado.statusCode).toBe(201)
    }
    const id = await manuscritoEnviado(pedir, autor.cookie, revista.sigla)
    if (receber) expect((await pedir(editor.cookie, 'POST', `/api/manuscritos/${id}/triagem`, { acao: 'receber' })).statusCode).toBe(200)
    return { editor, autor, r1, r2, revista, id }
  }
  type Cenario = Awaited<ReturnType<typeof cenario>>

  async function convidar(c: Cenario, revisor: Pessoa) {
    const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/convites`, { revisorId: revisor.id })
    expect(r.statusCode).toBe(201)
    const convites = (r.json() as { convites: { id: string; revisor: { id: string } }[] }).convites
    return convites.find((x) => x.revisor.id === revisor.id)?.id ?? ''
  }

  async function aceitar(c: Cenario, revisor: Pessoa) {
    const cid = await convidar(c, revisor)
    expect((await pedir(revisor.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: true, temConflito: false })).statusCode).toBe(200)
    return cid
  }

  const parecerCompleto = {
    resumoTrabalho: 'Resumo fictício do que o trabalho faz.',
    pontosMaiores: 'Falta controle fictício.',
    pontosMenores: null,
    pontosFortes: 'Boa discussão fictícia.',
    recomendacao: 'revisao_maior',
    notaEditor: 'Nota confidencial fictícia ao editor.',
  }

  async function entregue(c: Cenario, revisor: Pessoa) {
    expect((await pedir(revisor.cookie, 'PUT', `/api/manuscritos/${c.id}/parecer`, parecerCompleto)).statusCode).toBe(200)
    const ponto = { tipo: 'maior', secao: 'introducao', trecho: 'fictício de Introdução', texto: 'Explique melhor este trecho fictício.' }
    expect((await pedir(revisor.cookie, 'POST', `/api/manuscritos/${c.id}/pontos`, ponto)).statusCode).toBe(201)
    expect((await pedir(revisor.cookie, 'POST', `/api/manuscritos/${c.id}/parecer/entregar`)).statusCode).toBe(200)
  }

  return { membro, mensagens, etapaDe, avisosDe, darNome, cenario, convidar, aceitar, parecerCompleto, entregue }
}

export type Ajudantes = ReturnType<typeof ajudantesDeRevisao>
export type Pessoa = Awaited<ReturnType<Ajudantes['membro']>>
export type Cenario = Awaited<ReturnType<Ajudantes['cenario']>>
