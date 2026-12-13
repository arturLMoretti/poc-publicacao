// Triagem, convites de revisão, parecer, pontos e decisão (RF-007 a RF-012, RF-016; FL-006 a FL-008, FL-011, FL-012).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { etapas, type Etapa } from '@poc/compartilhado/manuscritos.ts'
import { podeMudar, TRANSICOES } from '../src/revisao/etapas.ts'
import {
  adminLogado, bancoDeTeste, bancoDono, type Metodo, pedidoDe, pessoaLogada, revistaDeTeste, servidorDeTeste,
} from './ajudantes.ts'
import { manuscritoEnviado } from './manuscrito-de-teste.ts'

const banco = bancoDeTeste()
const dono = bancoDono()
let app: FastifyInstance
let admin: Awaited<ReturnType<typeof adminLogado>>
let pedir: ReturnType<typeof pedidoDe>

beforeAll(async () => {
  app = await servidorDeTeste(banco)
  await app.ready()
  admin = await adminLogado(app, banco)
  pedir = pedidoDe(app)
})

afterAll(async () => {
  await app.close()
  await banco.destroy()
  await dono.destroy()
})

const membro = (segundoFator = true) => pessoaLogada(app, banco, segundoFator)
type Pessoa = Awaited<ReturnType<typeof membro>>
type Json = Record<string, unknown>

const mensagens = (r: { json: () => unknown }) => ((r.json() as { campos?: { mensagem: string }[] }).campos ?? []).map((c) => c.mensagem)
const etapaDe = async (id: string) => (await dono.selectFrom('manuscritos').select('etapa').where('id', '=', id).executeTakeFirstOrThrow()).etapa
const avisosDe = (usuarioId: string) => dono.selectFrom('avisos').select(['tipo', 'texto', 'link']).where('usuario_id', '=', usuarioId).orderBy('created_at').execute()

async function darNome(p: Pessoa, nome: string, afiliacao: string | null = null) {
  await dono.updateTable('usuarios').set({ nome, afiliacao }).where('id', '=', p.id).execute()
}

// Revista com editor, autor e dois revisores; o manuscrito já enviado e recebido na triagem.
async function cenario({ receber = true } = {}) {
  const editor = await membro()
  const autor = await membro(false)
  const r1 = await membro(false)
  const r2 = await membro(false)
  await darNome(r1, 'Rita Revisora Sigilosa')
  await darNome(r2, 'Rui Revisor Discreto')
  const revista = await revistaDeTeste(app, admin.cookie, [editor.id])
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

describe('triagem e painel (RF-007, RF-016)', () => {
  it('abrir registra "Recebido pelo editor" uma vez, e o autor vê na linha do tempo', async () => {
    const c = await cenario({ receber: false })
    expect(await etapaDe(c.id)).toBe('submetido')
    for (let i = 0; i < 2; i++) expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/triagem`, { acao: 'receber' })).statusCode).toBe(200)
    expect(await etapaDe(c.id)).toBe('triagem')
    const visto = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string }[] }
    expect(visto.eventos.filter((e) => e.tipo === 'recebido_pelo_editor')).toHaveLength(1)
  })

  it('recusar na triagem pede motivo, que o autor lê, e avisa o autor', async () => {
    const c = await cenario()
    const sem = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/triagem`, { acao: 'recusar', motivo: ' ' })
    expect(sem.statusCode).toBe(400)
    expect(mensagens(sem)).toContain('Escreva o motivo da recusa. O autor vai ler esse texto.')
    const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/triagem`, { acao: 'recusar', motivo: 'Fora do escopo fictício da revista.' })
    expect(r.statusCode).toBe(200)
    expect(await etapaDe(c.id)).toBe('recusado')
    const visto = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string; motivo: string | null }[] }
    expect(visto.eventos.find((e) => e.tipo === 'recusado_na_triagem')?.motivo).toBe('Fora do escopo fictício da revista.')
    expect((await avisosDe(c.autor.id)).map((a) => a.tipo)).toContain('recusado_na_triagem')
    const deNovo = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/triagem`, { acao: 'recusar', motivo: 'Outra vez.' })
    expect(deNovo.statusCode).toBe(409)
  })

  it('editor que submete não tria o próprio manuscrito; outro editor tria (AM-011)', async () => {
    const e1 = await membro()
    const e2 = await membro()
    const revista = await revistaDeTeste(app, admin.cookie, [e1.id, e2.id])
    const id = await manuscritoEnviado(pedir, e1.cookie, revista.sigla)
    expect((await pedir(e1.cookie, 'POST', `/api/manuscritos/${id}/triagem`, { acao: 'receber' })).statusCode).toBe(404)
    const painelDoAutor = (await pedir(e1.cookie, 'GET', `/api/revistas/${revista.sigla}/painel`)).json() as { manuscritos: { id: string; souAutor: boolean }[] }
    expect(painelDoAutor.manuscritos).toEqual([expect.objectContaining({ id, souAutor: true })])
    expect((await pedir(e2.cookie, 'POST', `/api/manuscritos/${id}/triagem`, { acao: 'receber' })).statusCode).toBe(200)
    expect(await etapaDe(id)).toBe('triagem')
  })

  it('painel lista os manuscritos da revista com a etapa, sem rascunhos', async () => {
    const c = await cenario()
    await pedir(c.autor.cookie, 'POST', '/api/manuscritos', { sigla: c.revista.sigla, titulo: 'Rascunho fictício' })
    const r = await pedir(c.editor.cookie, 'GET', `/api/revistas/${c.revista.sigla}/painel`)
    expect(r.statusCode).toBe(200)
    const p = r.json() as { revista: { prazos: { parecer: number } }; manuscritos: { id: string; etapa: string; souAutor: boolean }[] }
    expect(p.manuscritos).toEqual([expect.objectContaining({ id: c.id, etapa: 'triagem', souAutor: false })])
    expect(p.revista.prazos.parecer).toBe(21)
  })
})

describe('convidar revisores (RF-008)', () => {
  it('lista os revisores da revista com bloqueio e alerta de conflito', async () => {
    const c = await cenario()
    await darNome(c.r2, 'Rui Revisor Discreto', '  universidade fictícia ')
    await convidar(c, c.r1)
    const r = await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}/candidatos?busca=revis`)
    expect(r.statusCode).toBe(200)
    const lista = r.json() as { id: string; bloqueio: string | null; alerta: string | null }[]
    expect(lista).toEqual([
      expect.objectContaining({ id: c.r1.id, bloqueio: 'ja_convidado', alerta: null }),
      expect.objectContaining({ id: c.r2.id, bloqueio: null, alerta: 'mesma_afiliacao' }),
    ])
    const nada = (await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}/candidatos?busca=ninguém`)).json() as unknown[]
    expect(nada).toEqual([])
  })

  it('o primeiro convite leva a Em revisão, avisa o revisor e guarda o alerta de coautoria', async () => {
    const c = await cenario()
    // Coautoria anterior: r2 e o autor assinaram juntos outro manuscrito.
    const outro = await dono.selectFrom('manuscritos').select('id').where('id', '!=', c.id).limit(1).executeTakeFirstOrThrow()
    const ordem = (n: number) => dono.insertInto('autores_manuscrito').values({ manuscrito_id: outro.id, ordem: n, usuario_id: n === 90 ? c.autor.id : c.r2.id, nome: 'Fictício' })
    await ordem(90).execute()
    await ordem(91).execute()
    const cid = await convidar(c, c.r2)
    expect(await etapaDe(c.id)).toBe('em_revisao')
    const visao = (await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}/revisao`)).json() as { rodada: { numero: number }; convites: { alerta: string; situacao: string }[] }
    expect(visao.rodada.numero).toBe(1)
    expect(visao.convites).toEqual([expect.objectContaining({ alerta: 'coautoria_anterior', situacao: 'pendente' })])
    const avisos = await avisosDe(c.r2.id)
    expect(avisos.at(-1)).toEqual(expect.objectContaining({ tipo: 'convite_revisao', link: `/revisoes/${cid}` }))
    expect(avisos.at(-1)?.texto).toMatch(/^Você foi convidado para revisar '.+' na revista .+\. Responda até \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\.$/)
    const autorVe = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string }[] }
    expect(autorVe.eventos.map((e) => e.tipo)).toContain('enviado_para_revisao')
    expect(autorVe.eventos.map((e) => e.tipo)).not.toContain('revisor_convidado')
  })

  it('recusa convidar duas vezes, quem é autor e quem não é revisor da revista', async () => {
    const c = await cenario()
    await convidar(c, c.r1)
    const duas = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/convites`, { revisorId: c.r1.id })
    expect(duas.statusCode).toBe(409)
    expect(mensagens(duas)).toEqual(['Rita Revisora Sigilosa já foi convidado nesta rodada.'])
    await pedir(c.editor.cookie, 'POST', `/api/revistas/${c.revista.sigla}/membros`, { email: c.autor.email, papel: 'revisor' })
    const autor = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/convites`, { revisorId: c.autor.id })
    expect(mensagens(autor)).toEqual(['Autores do manuscrito não podem revisá-lo.'])
    const fora = await membro(false)
    const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/convites`, { revisorId: fora.id })
    expect(r.statusCode).toBe(400)
    expect(mensagens(r)).toEqual(['Escolha um revisor da revista.'])
  })

  it('não convida antes da triagem', async () => {
    const c = await cenario({ receber: false })
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/convites`, { revisorId: c.r1.id })).statusCode).toBe(409)
  })
})

describe('responder ao convite (RF-009)', () => {
  it('antes de aceitar o revisor vê título e resumo, mas não o texto', async () => {
    const c = await cenario()
    const cid = await convidar(c, c.r1)
    const lista = (await pedir(c.r1.cookie, 'GET', '/api/revisoes')).json() as { id: string; manuscrito: { resumo: string } }[]
    expect(lista).toEqual([expect.objectContaining({ id: cid, situacao: 'pendente' })])
    expect(lista[0]?.manuscrito.resumo).toBe('Resumo fictício do trabalho.')
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}`)).statusCode).toBe(404)
    expect((await pedir(c.r2.cookie, 'GET', `/api/revisoes/${cid}`)).statusCode).toBe(404)
  })

  it('aceitar dá acesso à versão em revisão, com número de revisor; responder de novo é conflito', async () => {
    const c = await cenario()
    const cid = await aceitar(c, c.r1)
    const visto = (await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { meuPapel: string; versoes: unknown[]; eventos: { tipo: string; numeroRevisor: number | null }[] }
    expect(visto.meuPapel).toBe('revisor')
    expect(visto.versoes).toHaveLength(1)
    expect(visto.eventos.find((e) => e.tipo === 'convite_aceito')?.numeroRevisor).toBe(1)
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/versoes/1`)).statusCode).toBe(200)
    const de = await pedir(c.r1.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: false, motivo: 'Mudei de ideia.' })
    expect(de.statusCode).toBe(409)
  })

  it('conflito declarado pede descrição e avisa o editor', async () => {
    const c = await cenario()
    const cid = await convidar(c, c.r1)
    const sem = await pedir(c.r1.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: true, temConflito: true })
    expect(mensagens(sem)).toEqual(['Descreva o conflito de interesses.'])
    const r = await pedir(c.r1.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: true, temConflito: true, descricaoConflito: 'Fui orientada por um coautor fictício.' })
    expect(r.statusCode).toBe(200)
    expect((await avisosDe(c.editor.id)).map((a) => a.tipo)).toContain('conflito_declarado')
    const visao = (await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}/revisao`)).json() as { convites: { descricaoConflito: string }[] }
    expect(visao.convites[0]?.descricaoConflito).toBe('Fui orientada por um coautor fictício.')
  })

  it('recusar avisa o editor com o motivo; o autor vê só que houve recusa', async () => {
    const c = await cenario()
    const cid = await convidar(c, c.r2)
    const r = await pedir(c.r2.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: false, motivo: 'Sem tempo neste mês fictício.' })
    expect(r.statusCode).toBe(204)
    expect((await avisosDe(c.editor.id)).at(-1)?.texto).toContain('Rui Revisor Discreto recusou o convite')
    expect((await avisosDe(c.editor.id)).at(-1)?.texto).toContain('Sem tempo neste mês fictício.')
    const autorVe = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string; motivo: string | null }[] }
    expect(autorVe.eventos.find((e) => e.tipo === 'convite_recusado')?.motivo).toBeNull()
    expect((await pedir(c.r2.cookie, 'GET', '/api/revisoes')).json()).toEqual([])
  })

  it('o editor cancela um convite em aberto; o revisor perde o acesso', async () => {
    const c = await cenario()
    const cid = await aceitar(c, c.r1)
    expect((await pedir(c.editor.cookie, 'DELETE', `/api/revisoes/${cid}`)).statusCode).toBe(200)
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}`)).statusCode).toBe(404)
    expect((await pedir(c.r1.cookie, 'GET', `/api/revisoes/${cid}`)).statusCode).toBe(404)
    expect((await avisosDe(c.r1.id)).at(-1)?.tipo).toBe('convite_cancelado')
    expect((await pedir(c.editor.cookie, 'DELETE', `/api/revisoes/${cid}`)).statusCode).toBe(409)
  })
})

describe('parecer e pontos (RF-010, RF-011)', () => {
  it('guarda o rascunho com a nota e prende pontos numerados ao trecho', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    const salvo = await pedir(c.r1.cookie, 'PUT', `/api/manuscritos/${c.id}/parecer`, { ...parecerCompleto, recomendacao: null })
    expect(salvo.statusCode).toBe(200)
    expect(salvo.json()).toEqual(expect.objectContaining({ situacao: 'rascunho', notaEditor: 'Nota confidencial fictícia ao editor.', numeroRevisor: 1, versao: 1 }))
    const novo = { tipo: 'duvida', secao: 'metodos', trecho: 'Materiais e métodos', texto: 'Qual a temperatura fictícia?' }
    const p1 = await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/pontos`, novo)
    expect(p1.json()).toEqual(expect.objectContaining({ rotulo: 'R1.1', secao: 'metodos', trecho: 'Materiais e métodos' }))
    const p2 = await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/pontos`, { ...novo, tipo: 'elogio' })
    expect((p2.json() as { rotulo: string }).rotulo).toBe('R1.2')
    expect((await pedir(c.r1.cookie, 'DELETE', `/api/manuscritos/${c.id}/pontos/1`)).statusCode).toBe(204)
    const p3 = await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/pontos`, novo)
    expect((p3.json() as { rotulo: string }).rotulo).toBe('R1.3')
    const lido = (await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)).json() as { pontos: { rotulo: string }[] }
    expect(lido.pontos.map((p) => p.rotulo)).toEqual(['R1.2', 'R1.3'])
    expect((await pedir(c.r1.cookie, 'DELETE', `/api/manuscritos/${c.id}/pontos/9`)).statusCode).toBe(404)
    const nota = { ...parecerCompleto, notaEditor: null }
    expect((await pedir(c.r1.cookie, 'PUT', `/api/manuscritos/${c.id}/parecer`, nota)).json()).toEqual(expect.objectContaining({ notaEditor: null }))
  })

  it('recusa trecho que não está na seção', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    const r = await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/pontos`, { tipo: 'menor', secao: 'conclusao', trecho: 'não existe', texto: 'Ponto fictício.' })
    expect(r.statusCode).toBe(400)
    expect(mensagens(r)).toEqual(['O trecho não foi encontrado na seção Conclusão.'])
  })

  it('entregar pede recomendação e resumo; depois de entregue nada muda, nem direto no banco', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    const vazio = await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/parecer/entregar`)
    expect(mensagens(vazio)).toEqual(['Escolha uma recomendação para entregar o parecer.', 'Escreva o resumo do trabalho.'])
    await entregue(c, c.r1)
    expect(await etapaDe(c.id)).toBe('decisao_editor')
    expect((await avisosDe(c.editor.id)).map((a) => a.tipo)).toEqual(expect.arrayContaining(['parecer_entregue', 'pareceres_entregues']))
    const mudar = await pedir(c.r1.cookie, 'PUT', `/api/manuscritos/${c.id}/parecer`, parecerCompleto)
    expect(mensagens(mudar)).toEqual(['Parecer entregue não pode ser alterado.'])
    expect((await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/parecer/entregar`)).statusCode).toBe(409)
    await expect(dono.updateTable('pareceres').set({ resumo_trabalho: 'mudado' }).execute()).rejects.toThrow(/parecer entregue não muda/)
  })

  it('com dois revisores, só passa a Aguardando decisão quando o último entrega', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    await aceitar(c, c.r2)
    await entregue(c, c.r1)
    expect(await etapaDe(c.id)).toBe('em_revisao')
    // Um revisor não vê o que o outro fez na linha do tempo.
    const r2Ve = (await pedir(c.r2.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string; numeroRevisor: number | null }[] }
    expect(r2Ve.eventos.filter((e) => e.numeroRevisor !== null).map((e) => e.numeroRevisor)).toEqual([2])
    // Nem o parecer, os pontos ou a nota do outro (AM-010).
    const meu = (await pedir(c.r2.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)).json() as { numeroRevisor: number; notaEditor: string | null; pontos: unknown[] }
    expect(meu).toEqual(expect.objectContaining({ numeroRevisor: 2, notaEditor: null, pontos: [] }))
    expect((await pedir(c.r2.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`)).statusCode).toBe(404)
    await entregue(c, c.r2)
    expect(await etapaDe(c.id)).toBe('decisao_editor')
  })

  it('quem não é revisor do manuscrito não escreve parecer', async () => {
    const c = await cenario()
    await convidar(c, c.r1)
    for (const p of [c.r1, c.autor, c.editor]) {
      expect((await pedir(p.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)).statusCode).toBe(404)
      expect((await pedir(p.cookie, 'PUT', `/api/manuscritos/${c.id}/parecer`, parecerCompleto)).statusCode).toBe(404)
    }
  })
})

describe('decisão e pareceres liberados (RF-012)', () => {
  it('o editor vê nomes e notas; o autor recebe a decisão e os pareceres sem nomes nem notas', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    await entregue(c, c.r1)
    const visao = (await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}/revisao`)).json() as { convites: { revisor: { nome: string }; parecer: { notaEditor: string; pontos: unknown[] } }[] }
    expect(visao.convites[0]?.revisor.nome).toBe('Rita Revisora Sigilosa')
    expect(visao.convites[0]?.parecer.notaEditor).toBe('Nota confidencial fictícia ao editor.')
    expect((await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`)).json()).toEqual([])
    const sem = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'revisao_maior', mensagem: ' ' })
    expect(mensagens(sem)).toEqual(['Escreva a mensagem ao autor.'])
    const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'revisao_maior', mensagem: 'Atenda aos pontos fictícios.' })
    expect(r.statusCode).toBe(200)
    expect(await etapaDe(c.id)).toBe('revisao_autor')
    const liberados = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`)).json() as { decisao: string; pareceres: Json[] }[]
    expect(liberados).toEqual([expect.objectContaining({ decisao: 'revisao_maior', mensagem: 'Atenda aos pontos fictícios.' })])
    expect(liberados[0]?.pareceres[0]).toEqual(expect.objectContaining({ numeroRevisor: 1, recomendacao: 'revisao_maior' }))
    expect(liberados[0]?.pareceres[0]).not.toHaveProperty('notaEditor')
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`)).statusCode).toBe(404)
    const prazo = await dono.selectFrom('rodadas').select('prazo_resposta_em').where('manuscrito_id', '=', c.id).executeTakeFirstOrThrow()
    expect(prazo.prazo_resposta_em).not.toBeNull()
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'aceitar', mensagem: 'De novo.' })).statusCode).toBe(409)
  })

  it('o autor nunca recebe id, nome ou e-mail de revisor, nem a nota (AM-009)', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    const cid = await convidar(c, c.r2)
    await pedir(c.r2.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: false, motivo: 'Motivo fictício reservado.' })
    await entregue(c, c.r1)
    await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'aceitar', mensagem: 'Aceito, fictício.' })
    const respostas = [
      await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`),
      await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`),
      await pedir(c.autor.cookie, 'GET', '/api/manuscritos'),
    ]
    const tudo = respostas.map((r) => r.body).join('\n') + JSON.stringify(await avisosDe(c.autor.id))
    for (const segredo of [c.r1.id, c.r2.id, c.r1.email, c.r2.email, 'Rita Revisora', 'Rui Revisor', 'Nota confidencial', 'Motivo fictício reservado']) {
      expect(tudo).not.toContain(segredo)
    }
  })

  it('sem parecer entregue só é possível recusar; decidir cancela os convites em aberto', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    await convidar(c, c.r2)
    const aceitarSem = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'aceitar', mensagem: 'Fictício.' })
    expect(mensagens(aceitarSem)).toEqual(['Sem parecer entregue, só é possível recusar.'])
    const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'recusar', mensagem: 'Recusa fictícia.' })
    expect(r.statusCode).toBe(200)
    expect(await etapaDe(c.id)).toBe('recusado')
    const convites = await dono.selectFrom('convites_revisao as cv').innerJoin('rodadas as r', 'r.id', 'cv.rodada_id').select('cv.situacao').where('r.manuscrito_id', '=', c.id).execute()
    expect(convites.map((x) => x.situacao)).toEqual(['cancelado', 'cancelado'])
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}`)).statusCode).toBe(404)
  })

  it('não decide antes da revisão', async () => {
    const c = await cenario()
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'recusar', mensagem: 'Fictício.' })).statusCode).toBe(409)
  })
})

describe('transições de etapa (AM-019)', () => {
  const proibidas = etapas.flatMap((de) => etapas.filter((para) => !(TRANSICOES.get(de) ?? []).includes(para)).map((para) => [de, para] as [Etapa, Etapa]))

  it.each(proibidas)('%s para %s é recusada', (de, para) => {
    expect(podeMudar(de, para)).toBe(false)
  })

  it('toda etapa tem regra', () => {
    expect([...TRANSICOES.keys()].sort()).toEqual([...etapas].sort())
  })
})

describe('matriz de permissões da revisão', () => {
  const rotasDoEditor = (c: Cenario, cid: string): [Metodo, string, object?][] => [
    ['GET', `/api/revistas/${c.revista.sigla}/painel`],
    ['POST', `/api/manuscritos/${c.id}/triagem`, { acao: 'receber' }],
    ['GET', `/api/manuscritos/${c.id}/candidatos`],
    ['GET', `/api/manuscritos/${c.id}/revisao`],
    ['POST', `/api/manuscritos/${c.id}/convites`, { revisorId: c.r2.id }],
    ['DELETE', `/api/revisoes/${cid}`],
    ['POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'recusar', mensagem: 'Fictício.' }],
  ]

  it('autor, revisor e outro membro não usam as rotas do editor; editor sem segundo fator recebe 403', async () => {
    const c = await cenario()
    const cid = await aceitar(c, c.r1)
    const outro = await membro()
    for (const p of [c.autor, c.r1, outro, admin]) {
      for (const [metodo, url, corpo] of rotasDoEditor(c, cid)) expect([metodo, url, (await pedir(p.cookie, metodo, url, corpo)).statusCode]).toEqual([metodo, url, 404])
    }
    await dono.updateTable('usuarios').set({ segundo_fator_ativo: false }).where('id', '=', c.editor.id).execute()
    for (const [metodo, url, corpo] of rotasDoEditor(c, cid)) expect((await pedir(c.editor.cookie, metodo, url, corpo)).statusCode).toBe(403)
  })

  it('sem sessão é 401', async () => {
    const c = await cenario()
    for (const url of ['/api/revisoes', `/api/manuscritos/${c.id}/parecer`, `/api/manuscritos/${c.id}/pareceres`]) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401)
    }
  })
})
