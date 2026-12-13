// Segunda rodada (RF-013, RF-014, RF-015, RF-027; FL-003, FL-013): carta de resposta, reenvio com avisos, leitura da
// carta por papel (AM-010), travas do banco na carta enviada e conferência da nova versão pelo revisor.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { adminLogado, bancoDeTeste, bancoDono, pedidoDe, servidorDeTeste } from './ajudantes.ts'
import { manuscritoCompleto } from './manuscrito-de-teste.ts'
import { ajudantesDeRevisao, type Cenario, type Pessoa } from './revisao-de-teste.ts'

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

afterEach(() => {
  vi.useRealTimers()
})

const { membro, mensagens, etapaDe, avisosDe, cenario, aceitar, entregue } = ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir }))

type Json = Record<string, unknown>
type Carta = { pontos: { rotulo: string; resposta: Json | null }[]; avisos: { tipo: string; mensagem: string; ponto: string | null }[]; prazoRespostaEm: string | null; decisao: string }

const TEXTO_NOVO = 'Texto revisto da Introdução, agora com o controle fictício pedido.'

// Texto da nova versão: a Introdução muda; o resto fica igual à V1.
function textoNovo(introducao = TEXTO_NOVO) {
  const { titulo, resumo, palavrasChave, declaracaoConflito, resumoSimples, secoes } = manuscritoCompleto()
  return { titulo, resumo, palavrasChave, declaracaoConflito, resumoSimples, secoes: secoes.map((s) => (s.chave === 'introducao' ? { ...s, texto: introducao } : s)) }
}

// Dois revisores entregam um ponto cada sobre o mesmo trecho da Introdução e o editor pede revisão maior.
async function decidido(decisao = 'revisao_maior', prazoDias = 30) {
  const c = await cenario()
  await dono.updateTable('revistas').set({ prazo_resposta_autor_dias: prazoDias }).where('sigla', '=', c.revista.sigla).execute()
  await aceitar(c, c.r1)
  await aceitar(c, c.r2)
  await entregue(c, c.r1)
  await entregue(c, c.r2)
  const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao, mensagem: 'Revise o controle fictício.' })
  expect(r.statusCode).toBe(200)
  return c
}

const carta = async (c: Cenario) => (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/carta`)).json() as Carta
const guardar = (c: Cenario, respostas: Json[], texto = textoNovo()) => pedir(c.autor.cookie, 'PUT', `/api/manuscritos/${c.id}/carta`, { texto, respostas })
const reenviar = (c: Cenario, corpo: Json) => pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/versoes`, corpo)
const alterei = (ponto: string, trecho = 'agora com o controle fictício') => ({ ponto, acao: 'alterei', texto: 'Incluí o controle.', secao: 'introducao', trecho })

// Carta guardada com R1.1 alterado e R2.1 esclarecido citando um ponto que não existe; reenviada com os avisos.
async function reenviado() {
  const c = await decidido()
  expect((await guardar(c, [alterei('R1.1'), { ponto: 'R2.1', acao: 'esclareci', texto: 'Ver também R9.9.', secao: null, trecho: null }])).statusCode).toBe(200)
  expect((await reenviar(c, { resumoMudancas: 'Incluí o controle fictício.', confirmarAvisos: true })).statusCode).toBe(201)
  return c
}

async function convidarDeNovo(c: Cenario, revisor: Pessoa) {
  const r = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/convites`, { revisorId: revisor.id })
  expect(r.statusCode).toBe(201)
  const cid = (r.json() as { convites: { id: string; revisor: { id: string } }[] }).convites.find((x) => x.revisor.id === revisor.id)?.id
  expect((await pedir(revisor.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: true, temConflito: false })).statusCode).toBe(200)
}

describe('carta de resposta (RF-013)', () => {
  it('o autor vê a decisão, o prazo e os pontos sem resposta; só o autor abre a carta', async () => {
    const c = await decidido()
    const lida = await carta(c)
    expect(lida.decisao).toBe('revisao_maior')
    expect(lida.prazoRespostaEm).not.toBeNull()
    expect(lida.pontos.map((p) => p.rotulo)).toEqual(['R1.1', 'R2.1'])
    expect(lida.avisos.map((a) => a.mensagem)).toEqual(['R1.1 ainda não tem resposta.', 'R2.1 ainda não tem resposta.'])
    for (const outro of [c.editor, c.r1]) expect((await pedir(outro.cookie, 'GET', `/api/manuscritos/${c.id}/carta`)).statusCode).toBe(404)
    expect((await pedir(c.r1.cookie, 'PUT', `/api/manuscritos/${c.id}/carta`, { texto: textoNovo(), respostas: [] })).statusCode).toBe(404)
  })

  it('discordo pede justificativa, alterei pede o trecho, e o trecho precisa existir na nova versão', async () => {
    const c = await decidido()
    const sem = await guardar(c, [{ ponto: 'R2.1', acao: 'discordo', texto: ' ', secao: null, trecho: null }])
    expect(mensagens(sem)).toContain('Explique por que você discorda de R2.1.')
    const semTrecho = await guardar(c, [{ ponto: 'R1.1', acao: 'alterei', texto: null, secao: null, trecho: null }])
    expect(mensagens(semTrecho)).toContain('Escolha a seção e o trecho da nova versão que você alterou em R1.1.')
    const naoAchou = await guardar(c, [alterei('R1.1', 'trecho que não existe')])
    expect(mensagens(naoAchou)).toEqual(['O trecho de R1.1 não foi encontrado na seção Introdução.'])
    const alheio = await guardar(c, [{ ponto: 'R7.7', acao: 'esclareci', texto: 'Fictício.', secao: null, trecho: null }])
    expect(mensagens(alheio)).toEqual(['O ponto R7.7 não é desta rodada.'])
  })

  it('guarda o texto e as respostas juntos, com o trecho alterado apontando a nova versão', async () => {
    const c = await decidido()
    const r = await guardar(c, [alterei('R1.1')])
    expect(r.statusCode).toBe(200)
    const lida = r.json() as Carta & { texto: { secoes: { chave: string; texto: string }[] } }
    expect(lida.texto.secoes.find((s) => s.chave === 'introducao')?.texto).toBe(TEXTO_NOVO)
    expect(lida.pontos[0]?.resposta).toEqual({ acao: 'alterei', texto: 'Incluí o controle.', secao: 'introducao', trecho: 'agora com o controle fictício' })
    expect((await guardar(c, [])).statusCode).toBe(200)
    expect((await carta(c)).pontos.every((p) => p.resposta === null)).toBe(true)
  })
})

describe('reenvio e checagens (RF-013, RF-014)', () => {
  it('sem resumo das mudanças não envia', async () => {
    const c = await decidido()
    const r = await reenviar(c, { resumoMudancas: '  ', confirmarAvisos: true })
    expect(r.statusCode).toBe(400)
    expect(mensagens(r)).toEqual(['Escreva o resumo das mudanças para enviar a nova versão.'])
    expect(await etapaDe(c.id)).toBe('revisao_autor')
  })

  it('com avisos abertos pede confirmação e lista os avisos', async () => {
    const c = await decidido()
    await guardar(c, [alterei('R1.1'), { ponto: 'R2.1', acao: 'esclareci', texto: 'Ver também R9.9.', secao: null, trecho: null }])
    const avisos = (await carta(c)).avisos
    expect(avisos.map((a) => a.tipo)).toEqual(['mesmo_trecho', 'citacao_inexistente'])
    const r = await reenviar(c, { resumoMudancas: 'Incluí o controle fictício.' })
    expect(r.statusCode).toBe(409)
    expect(mensagens(r)).toEqual(['R1.1 e R2.1 falam do mesmo trecho e têm respostas diferentes.', 'A resposta cita R9.9, que não existe.'])
    expect(await etapaDe(c.id)).toBe('revisao_autor')
  })

  it('confirmado, cria a V2 com o resumo, abre a rodada 2, registra os avisos e avisa o editor', async () => {
    const c = await reenviado()
    expect(await etapaDe(c.id)).toBe('em_revisao')
    const v2 = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/versoes/2`)).json() as { resumoMudancas: string; secoes: { chave: string; texto: string }[] }
    expect(v2.resumoMudancas).toBe('Incluí o controle fictício.')
    expect(v2.secoes.find((s) => s.chave === 'introducao')?.texto).toBe(TEXTO_NOVO)
    const rodadas = await dono.selectFrom('rodadas as r').innerJoin('versoes as v', 'v.id', 'r.versao_id').select(['r.numero', 'v.numero as versao', 'r.decisao']).where('r.manuscrito_id', '=', c.id).orderBy('r.numero').execute()
    expect(rodadas).toEqual([{ numero: 1, versao: 1, decisao: 'revisao_maior' }, { numero: 2, versao: 2, decisao: null }])
    const visto = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { versaoAtual: number; eventos: { tipo: string; motivo: string | null }[] }
    expect(visto.versaoAtual).toBe(2)
    expect(visto.eventos.find((e) => e.tipo === 'reenviado')?.motivo).toBe('Enviada com 2 avisos: R1.1 e R2.1 falam do mesmo trecho e têm respostas diferentes. A resposta cita R9.9, que não existe.')
    expect((await avisosDe(c.editor.id)).map((a) => a.tipo)).toContain('manuscrito_reenviado')
    expect((await guardar(c, [])).statusCode).toBe(409)
    expect((await reenviar(c, { resumoMudancas: 'De novo.', confirmarAvisos: true })).statusCode).toBe(409)
  })

  it('sem nada guardado, envia só com o resumo e o texto da V1 (os avisos de pontos sem resposta ficam registrados)', async () => {
    const c = await decidido('revisao_menor')
    expect((await reenviar(c, { resumoMudancas: 'Sem mudanças no texto.', confirmarAvisos: true })).statusCode).toBe(201)
    const cartas = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/cartas`)).json() as { avisosIgnorados: string[]; itens: { resposta: unknown }[] }[]
    expect(cartas[0]?.avisosIgnorados).toEqual(['R1.1 ainda não tem resposta.', 'R2.1 ainda não tem resposta.'])
    expect(cartas[0]?.itens.map((i) => i.resposta)).toEqual([null, null])
  })

  it('o texto da nova versão precisa estar completo', async () => {
    const c = await decidido()
    expect((await guardar(c, [], { ...textoNovo(), resumo: '' })).statusCode).toBe(200)
    const r = await reenviar(c, { resumoMudancas: 'Fictício.', confirmarAvisos: true })
    expect(r.statusCode).toBe(400)
    expect(mensagens(r)[0]).toContain('Faltam preencher: resumo.')
  })

  it('depois do prazo de resposta não guarda nem envia', async () => {
    const c = await decidido('revisao_maior', 1)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * 24 * 60 * 60 * 1000 })
    const r = await reenviar(c, { resumoMudancas: 'Fictício.', confirmarAvisos: true })
    expect(r.statusCode).toBe(409)
    expect(mensagens(r)[0]).toMatch(/^O prazo para reenviar terminou em .+\. Fale com o editor para reabrir\.$/)
    expect((await guardar(c, [])).statusCode).toBe(409)
  })

  it('a carta enviada e as respostas não mudam no banco', async () => {
    const c = await reenviado()
    const enviada = await dono.selectFrom('cartas_resposta as c').innerJoin('rodadas as r', 'r.id', 'c.rodada_id').select(['c.id']).where('r.manuscrito_id', '=', c.id).executeTakeFirstOrThrow()
    await expect(dono.updateTable('cartas_resposta').set({ avisos_ignorados: '[]' }).where('id', '=', enviada.id).execute()).rejects.toThrow(/carta enviada não muda/)
    await expect(dono.updateTable('respostas_ponto').set({ texto: 'Outro.' }).where('carta_id', '=', enviada.id).execute()).rejects.toThrow(/resposta de carta enviada não muda/)
  })

  it('só o autor guarda a carta e reenvia; editor, revisor, outro membro e admin não (matriz do TRD)', async () => {
    const c = await decidido()
    for (const p of [c.editor, c.r1, await membro(), admin]) {
      expect((await pedir(p.cookie, 'PUT', `/api/manuscritos/${c.id}/carta`, { texto: textoNovo(), respostas: [] })).statusCode).toBe(404)
      expect((await pedir(p.cookie, 'POST', `/api/manuscritos/${c.id}/versoes`, { resumoMudancas: 'Fictício.', confirmarAvisos: true })).statusCode).toBe(404)
    }
    expect(await etapaDe(c.id)).toBe('revisao_autor')
  })

  it('fora de "Revisão do autor" a carta não abre', async () => {
    const c = await cenario()
    expect((await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/carta`)).statusCode).toBe(409)
  })
})

describe('leitura da carta enviada (RF-013, RF-027, AM-010)', () => {
  it('autor e editor leem a carta inteira; o revisor só a lê ao aceitar a nova rodada, e só os pontos dele', async () => {
    const c = await reenviado()
    for (const quem of [c.autor, c.editor]) {
      const cartas = (await pedir(quem.cookie, 'GET', `/api/manuscritos/${c.id}/cartas`)).json() as { versaoAnterior: number; versaoNova: number; itens: { rotulo: string }[]; avisosIgnorados: string[] }[]
      expect(cartas).toHaveLength(1)
      expect(cartas[0]).toMatchObject({ versaoAnterior: 1, versaoNova: 2 })
      expect(cartas[0]?.itens.map((i) => i.rotulo)).toEqual(['R1.1', 'R2.1'])
      expect(cartas[0]?.avisosIgnorados).toHaveLength(2)
    }
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/cartas`)).json()).toEqual([])
    await convidarDeNovo(c, c.r1)
    const doRevisor = (await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/cartas`)).json() as { itens: { rotulo: string; resposta: { trecho: string } }[]; avisosIgnorados: string[] }[]
    expect(doRevisor[0]?.itens.map((i) => i.rotulo)).toEqual(['R1.1'])
    expect(doRevisor[0]?.itens[0]?.resposta.trecho).toBe('agora com o controle fictício')
    expect(doRevisor[0]?.avisosIgnorados).toEqual([])
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/versoes/1`)).statusCode).toBe(200)
    expect((await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/versoes/2`)).statusCode).toBe(200)
  })
})

describe('conferência da nova versão (RF-015)', () => {
  it('o revisor da V1 vê os pontos dele com a resposta, a seção comentada em destaque e o trecho que mudou', async () => {
    const c = await reenviado()
    await convidarDeNovo(c, c.r1)
    const p = (await pedir(c.r1.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)).json() as { versao: number; conferencia: { versaoAnterior: number; secoes: unknown[]; pontos: Json[] } }
    expect(p.versao).toBe(2)
    expect(p.conferencia.versaoAnterior).toBe(1)
    expect(p.conferencia.secoes).toEqual([{ chave: 'introducao', titulo: 'Introdução', mudou: true }])
    expect(p.conferencia.pontos).toEqual([expect.objectContaining({ rotulo: 'R1.1', marca: null, trechoMudou: true, resposta: expect.objectContaining({ acao: 'alterei' }) })])
  })

  it('sem marca não entrega; a marca entra no parecer liberado depois da decisão', async () => {
    const c = await reenviado()
    await convidarDeNovo(c, c.r1)
    const base = `/api/manuscritos/${c.id}/parecer`
    await pedir(c.r1.cookie, 'PUT', base, { resumoTrabalho: 'Resumo fictício.', pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: 'aceitar', notaEditor: null })
    const sem = await pedir(c.r1.cookie, 'POST', `${base}/entregar`)
    expect(sem.statusCode).toBe(400)
    expect(mensagens(sem)).toEqual(['Marque o atendimento de 1 ponto para entregar.'])
    expect((await pedir(c.r1.cookie, 'PUT', `${base}/atendimentos/99`, { marca: 'atendido' })).statusCode).toBe(404)
    expect((await pedir(c.r2.cookie, 'PUT', `${base}/atendimentos/1`, { marca: 'atendido' })).statusCode).toBe(409)
    expect((await pedir(c.r1.cookie, 'PUT', `${base}/atendimentos/1`, { marca: 'parcial' })).statusCode).toBe(200)
    const marcado = await pedir(c.r1.cookie, 'PUT', `${base}/atendimentos/1`, { marca: 'atendido' })
    expect((marcado.json() as { conferencia: { pontos: { marca: string }[] } }).conferencia.pontos[0]?.marca).toBe('atendido')
    const novo = await pedir(c.r1.cookie, 'POST', `/api/manuscritos/${c.id}/pontos`, { tipo: 'menor', secao: 'introducao', trecho: 'controle fictício pedido', texto: 'Detalhe fictício.' })
    expect((novo.json() as { rotulo: string }).rotulo).toBe('R1.2')
    expect((await pedir(c.r1.cookie, 'POST', `${base}/entregar`)).statusCode).toBe(200)
    expect((await pedir(c.r1.cookie, 'PUT', `${base}/atendimentos/1`, { marca: 'parcial' })).statusCode).toBe(409)
    const eventos = (await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { eventos: { tipo: string; rodada: number | null }[] }
    expect(eventos.eventos.filter((e) => e.rodada === 2).map((e) => e.tipo)).toEqual(expect.arrayContaining(['nova_versao_conferida', 'parecer_entregue']))
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'aceitar', mensagem: 'Aceito, fictício.' })).statusCode).toBe(200)
    const rodadas = (await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`)).json() as { numero: number; pareceres: { atendimentos: unknown[] }[] }[]
    expect(rodadas.find((r) => r.numero === 2)?.pareceres[0]?.atendimentos).toEqual([{ rotulo: 'R1.1', marca: 'atendido' }])
  })

  it('revisor novo na rodada 2 não tem o que conferir', async () => {
    const c = await reenviado()
    const r3 = await ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir })).membro(false)
    expect((await pedir(c.editor.cookie, 'POST', `/api/revistas/${c.revista.sigla}/membros`, { email: r3.email, papel: 'revisor' })).statusCode).toBe(201)
    await convidarDeNovo(c, r3)
    const p = (await pedir(r3.cookie, 'GET', `/api/manuscritos/${c.id}/parecer`)).json() as { conferencia: unknown }
    expect(p.conferencia).toBeNull()
  })
})

describe('o autor nunca recebe a identidade de revisor na segunda rodada (AM-009)', () => {
  it('carta, cartas, pareceres e avisos do autor', async () => {
    const c = await decidido()
    const emEdicao = await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/carta`)
    await guardar(c, [alterei('R1.1')])
    await reenviar(c, { resumoMudancas: 'Fictício.', confirmarAvisos: true })
    const respostas = [emEdicao, await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/cartas`), await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}/pareceres`)]
    const tudo = respostas.map((r) => r.body).join('\n') + JSON.stringify(await avisosDe(c.autor.id))
    for (const segredo of [c.r1.id, c.r2.id, c.r1.email, c.r2.email, 'Rita Revisora', 'Rui Revisor', 'Nota confidencial']) expect(tudo).not.toContain(segredo)
  })
})

it('as seções do modelo seguem as mesmas da V1 (sanidade do texto de teste)', () => {
  expect(textoNovo().secoes.map((s) => s.chave)).toEqual(MODELO_SECOES.map((s) => s.chave))
})
