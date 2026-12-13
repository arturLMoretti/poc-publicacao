// Sino de avisos, lembretes de prazo e rotina diária (RF-017; FL-002, FL-007, FL-011, FL-012).
// Os prazos de teste caem num dia de calendário de Brasília contado a partir de hoje, ao meio-dia, para que o
// número de dias do lembrete não dependa da hora em que o teste roda.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { sql } from 'kysely'
import type { ListaAvisos } from '@poc/compartilhado/avisos.ts'
import { emTransacao } from '../src/banco.ts'
import { apagarAvisosAntigos, rodarRotinaDiaria } from '../src/rotina/diaria.ts'
import { enviarLembretes } from '../src/rotina/lembretes.ts'
import { adminLogado, bancoDeTeste, bancoDono, comOrigem, pedidoDe, servidorDeTeste } from './ajudantes.ts'
import { ajudantesDePublicacao } from './publicacao-de-teste.ts'
import { ajudantesDeRevisao } from './revisao-de-teste.ts'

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

const revisao = ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir }))
const publicacao = ajudantesDePublicacao(() => ({ app, banco, dono, admin, pedir }))
const { membro, cenario, aceitar, convidar, entregue, avisosDe } = revisao

// Meio-dia de Brasília, daqui a N dias de calendário.
const emDias = (dias: number) => sql<Date>`(((now() AT TIME ZONE 'America/Sao_Paulo')::date + ${dias}::int) + time '12:00') AT TIME ZONE 'America/Sao_Paulo'`
const lembrar = () => emTransacao(banco, null, (trx) => enviarLembretes(trx))
const lembretesDe = async (usuarioId: string) => (await avisosDe(usuarioId)).filter((a) => a.tipo.startsWith('lembrete_'))
const lista = async (cookie: string) => {
  const r = await pedir(cookie, 'GET', '/api/avisos')
  expect(r.statusCode).toBe(200)
  return r.json() as ListaAvisos
}

async function avisoPara(usuarioId: string, texto: string, extra: { lido_em?: Date; created_at?: unknown } = {}) {
  return dono.insertInto('avisos').values({ usuario_id: usuarioId, tipo: 'teste_aviso', texto, link: '/manuscritos', ...extra } as never).returning('id').executeTakeFirstOrThrow()
}

describe('sino de avisos (RF-017)', () => {
  it('lista só os avisos da própria pessoa, os mais novos primeiro, com a contagem dos não lidos', async () => {
    const ana = await membro(false)
    const outra = await membro(false)
    await avisoPara(ana.id, 'Primeiro aviso fictício.')
    await avisoPara(ana.id, 'Segundo aviso fictício.')
    await avisoPara(outra.id, 'Aviso de outra pessoa.')
    const lidos = await lista(ana.cookie)
    expect(lidos.avisos.map((a) => a.texto)).toEqual(['Segundo aviso fictício.', 'Primeiro aviso fictício.'])
    expect(lidos.avisos[0]).toMatchObject({ tipo: 'teste_aviso', link: '/manuscritos', lido: false })
    expect(lidos.naoLidos).toBe(2)
    expect((await pedir(ana.cookie, 'GET', '/api/avisos/nao-lidos')).json()).toEqual({ naoLidos: 2 })
  })

  it('sem sessão, o sino responde 401', async () => {
    for (const url of ['/api/avisos', '/api/avisos/nao-lidos']) expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401)
    const r = await app.inject({ method: 'POST', url: '/api/avisos/lidos', headers: comOrigem, payload: { todos: true } })
    expect(r.statusCode).toBe(401)
  })

  it('marca como lidos os avisos da lista; id de outra pessoa não muda nada', async () => {
    const ana = await membro(false)
    const outra = await membro(false)
    const a1 = await avisoPara(ana.id, 'Aviso fictício 1.')
    await avisoPara(ana.id, 'Aviso fictício 2.')
    const alheio = await avisoPara(outra.id, 'Aviso fictício alheio.')
    expect((await pedir(ana.cookie, 'POST', '/api/avisos/lidos', { ids: [a1.id, alheio.id] })).statusCode).toBe(204)
    const depois = await lista(ana.cookie)
    expect(depois.naoLidos).toBe(1)
    expect(depois.avisos.find((a) => a.id === a1.id)?.lido).toBe(true)
    expect((await lista(outra.cookie)).naoLidos).toBe(1)
    expect((await pedir(ana.cookie, 'POST', '/api/avisos/lidos', { todos: true })).statusCode).toBe(204)
    expect((await lista(ana.cookie)).naoLidos).toBe(0)
  })

  it('recusa pedido de marcar sem lista ou com campo a mais', async () => {
    const ana = await membro(false)
    for (const corpo of [{}, { ids: [] }, { todos: false }, { todos: true, ids: [] }]) {
      expect((await pedir(ana.cookie, 'POST', '/api/avisos/lidos', corpo)).statusCode).toBe(400)
    }
  })

  it('parecer entregue chega como aviso ao editor, com o link do manuscrito', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    await entregue(c, c.r1)
    const doEditor = await lista(c.editor.cookie)
    expect(doEditor.avisos.find((a) => a.tipo === 'parecer_entregue')).toMatchObject({ link: `/m/${c.id}`, lido: false })
  })
})

describe('lembretes de prazo (RF-017)', () => {
  it('revisor recebe lembrete 2 dias antes do prazo do parecer, uma vez só; com 3 dias, ainda não', async () => {
    const c = await cenario()
    const cid1 = await aceitar(c, c.r1)
    const cid2 = await aceitar(c, c.r2)
    await dono.updateTable('convites_revisao').set({ prazo_parecer_em: emDias(2) }).where('id', '=', cid1).execute()
    await dono.updateTable('convites_revisao').set({ prazo_parecer_em: emDias(3) }).where('id', '=', cid2).execute()
    await lembrar()
    await lembrar()
    const titulo = (await dono.selectFrom('manuscritos').select('titulo').where('id', '=', c.id).executeTakeFirstOrThrow()).titulo
    expect(await lembretesDe(c.r1.id)).toEqual([
      { tipo: 'lembrete_parecer', texto: `Faltam 2 dias para entregar o parecer de '${titulo}'.`, link: `/m/${c.id}/parecer` },
    ])
    expect(await lembretesDe(c.r2.id)).toEqual([])
  })

  it('parecer já entregue não gera lembrete', async () => {
    const c = await cenario()
    const cid = await aceitar(c, c.r1)
    await aceitar(c, c.r2)
    await entregue(c, c.r1)
    await dono.updateTable('convites_revisao').set({ prazo_parecer_em: emDias(2) }).where('id', '=', cid).execute()
    await lembrar()
    expect(await lembretesDe(c.r1.id)).toEqual([])
  })

  it('convite sem resposta: o revisor recebe lembrete na véspera se a rotina perdeu o dia', async () => {
    const c = await cenario()
    const cid = await convidar(c, c.r1)
    await dono.updateTable('convites_revisao').set({ prazo_aceite_em: emDias(1) }).where('id', '=', cid).execute()
    await lembrar()
    const [lembrete] = await lembretesDe(c.r1.id)
    expect(lembrete?.tipo).toBe('lembrete_aceite')
    expect(lembrete?.texto).toMatch(/^Falta 1 dia para o prazo de responder ao convite de revisão em "/)
    expect(lembrete?.link).toBe('/revisoes')
  })

  it('prazo vencido não gera lembrete', async () => {
    const c = await cenario()
    const cid = await convidar(c, c.r1)
    await dono.updateTable('convites_revisao').set({ prazo_aceite_em: sql<Date>`now() - interval '1 hour'` }).where('id', '=', cid).execute()
    await lembrar()
    expect(await lembretesDe(c.r1.id)).toEqual([])
  })

  it('triagem: os editores recebem lembrete, menos o editor que é autor do manuscrito', async () => {
    const c = await cenario({ receber: false })
    const outro = await membro()
    await dono.insertInto('editores_revista').values({ revista_id: c.revista.id, usuario_id: outro.id, adicionado_por: admin.id }).execute()
    await dono.insertInto('acesso').values({ manuscrito_id: c.id, usuario_id: outro.id, papel: 'autor', concedido_por: c.autor.id }).execute()
    await dono.updateTable('manuscritos').set({ prazo_em: emDias(2) }).where('id', '=', c.id).execute()
    await lembrar()
    expect((await lembretesDe(c.editor.id)).map((a) => a.texto)).toEqual([expect.stringMatching(/^Faltam 2 dias para o prazo de triagem em "/)])
    expect(await lembretesDe(outro.id)).toEqual([])
    expect(await lembretesDe(c.autor.id)).toEqual([])
  })

  it('reenvio: os autores recebem lembrete sem nada que revele os revisores (AM-009)', async () => {
    const c = await cenario()
    await aceitar(c, c.r1)
    await aceitar(c, c.r2)
    await entregue(c, c.r1)
    await entregue(c, c.r2)
    // A rodada decidida não muda mais (gatilho do banco): o prazo de 2 dias vem da revista.
    await dono.updateTable('revistas').set({ prazo_resposta_autor_dias: 2 }).where('id', '=', c.revista.id).execute()
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'revisao_maior', mensagem: 'Revise o controle fictício.' })).statusCode).toBe(200)
    await lembrar()
    const [lembrete] = await lembretesDe(c.autor.id)
    expect(lembrete).toMatchObject({ tipo: 'lembrete_resposta', link: `/m/${c.id}/reenviar` })
    const visto = JSON.stringify(await lista(c.autor.cookie))
    for (const r of [c.r1, c.r2]) {
      expect(visto).not.toContain(r.id)
      expect(visto).not.toContain(r.email)
    }
    for (const nome of ['Rita Revisora Sigilosa', 'Rui Revisor Discreto']) expect(visto).not.toContain(nome)
  })

  it('retirada: coautor que não se manifestou e editor recebem lembrete; quem pediu, não', async () => {
    const c = await publicacao.publicada()
    const co = await publicacao.coautor(c)
    const sem = await publicacao.coautor(c)
    expect((await pedir(c.autor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/retirada`, { motivo: 'Erro fictício nos dados', avisouCoautoresSemConta: true })).statusCode).toBe(201)
    const retirada = await dono.selectFrom('retiradas as rt').innerJoin('publicacoes as p', 'p.id', 'rt.publicacao_id').select('rt.id').where('p.manuscrito_id', '=', c.id).executeTakeFirstOrThrow()
    expect((await pedir(sem.cookie, 'POST', `/api/retiradas/${retirada.id}/manifestacao`, { texto: 'Concordo, fictício.' })).statusCode).toBe(201)
    await dono.updateTable('retiradas').set({ prazo_manifestacao_em: emDias(2), prazo_decisao_em: emDias(2) }).where('id', '=', retirada.id).execute()
    await lembrar()
    expect((await lembretesDe(co.id)).map((a) => [a.tipo, a.link])).toEqual([['lembrete_manifestacao', `/m/${c.id}/retirada`]])
    expect(await lembretesDe(sem.id)).toEqual([])
    expect(await lembretesDe(c.autor.id)).toEqual([])
    expect((await lembretesDe(c.editor.id)).map((a) => a.tipo)).toEqual(['lembrete_decisao_retirada'])
  })
})

describe('rotina diária', () => {
  it('apaga avisos lidos há mais de 180 dias e não lidos há mais de 1 ano; o resto fica', async () => {
    const ana = await membro(false)
    const dias = (n: number) => sql<Date>`now() - make_interval(days => ${n}::int)`
    await avisoPara(ana.id, 'Lido há 181 dias.', { lido_em: dias(181) as never, created_at: dias(200) })
    await avisoPara(ana.id, 'Lido há 10 dias.', { lido_em: dias(10) as never, created_at: dias(400) })
    await avisoPara(ana.id, 'Não lido há 2 anos.', { created_at: dias(730) })
    await avisoPara(ana.id, 'Não lido há 200 dias.', { created_at: dias(200) })
    await emTransacao(banco, null, (trx) => apagarAvisosAntigos(trx))
    expect((await avisosDe(ana.id)).map((a) => a.texto).sort()).toEqual(['Lido há 10 dias.', 'Não lido há 200 dias.'])
  })

  it('roda lembretes, retiradas, a guarda dos avisos e as exportações e devolve só contagens', async () => {
    const c = await cenario()
    const cid = await convidar(c, c.r1)
    await dono.updateTable('convites_revisao').set({ prazo_aceite_em: emDias(2) }).where('id', '=', cid).execute()
    const resultado = await rodarRotinaDiaria(banco)
    expect(Object.keys(resultado).sort()).toEqual(['atrasados', 'avisosApagados', 'exportacoesApagadas', 'exportacoesGeradas', 'lembretes', 'prontos'])
    expect(resultado.lembretes).toBeGreaterThanOrEqual(1)
    expect((await lembretesDe(c.r1.id)).map((a) => a.tipo)).toEqual(['lembrete_aceite'])
  })
})
