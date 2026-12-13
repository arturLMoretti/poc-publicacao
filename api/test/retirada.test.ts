// Pedido de retirada (RF-033; FL-005, FL-010): os quatro passos (pedido, manifestação em 15 dias, decisão do editor,
// texto fora do ar), o pedido sem coautores membros, os prazos, o aviso de atraso, os avisos e quem pode cada passo.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { sql } from 'kysely'
import { CONFIRME_AVISO, type EstadoRetirada, PEDIDO_JA_ABERTO } from '@poc/compartilhado/retirada.ts'
import { emTransacao } from '../src/banco.ts'
import { atualizarRetiradas } from '../src/publicacao/retirada.ts'
import { adminLogado, bancoDeTeste, bancoDono, pedidoDe, servidorDeTeste } from './ajudantes.ts'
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

const { membro, publicada, coautor, correcaoDe, lerPublica, pagina, eventosDe, avisosDe, mensagens } = ajudantesDePublicacao(() => ({ app, banco, dono, admin, pedir }))
const revisao = ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir }))
type Publicada = Awaited<ReturnType<typeof publicada>>
type Pessoa = Awaited<ReturnType<typeof membro>>

const MOTIVO = 'Encontramos um erro fictício nos dados'
const estado = async (cookie: string, sufixo: string) => {
  const r = await pedir(cookie, 'GET', `/api/publicacoes/${sufixo}/retirada`)
  expect(r.statusCode).toBe(200)
  return r.json() as EstadoRetirada
}
const pedirRetirada = (cookie: string, sufixo: string, corpo: Record<string, unknown> = { motivo: MOTIVO, avisouCoautoresSemConta: true }) =>
  pedir(cookie, 'POST', `/api/publicacoes/${sufixo}/retirada`, corpo)
const manifestar = (cookie: string, id: string, texto = 'Concordo com a retirada fictícia.') => pedir(cookie, 'POST', `/api/retiradas/${id}/manifestacao`, { texto })
const decidir = (cookie: string, id: string, corpo: Record<string, unknown>) => pedir(cookie, 'POST', `/api/retiradas/${id}/decisao`, corpo)

// Publicação com um coautor membro e o pedido do autor já feito.
async function comPedido(): Promise<Publicada & { co: Pessoa; pedidoId: string }> {
  const c = await publicada()
  const co = await coautor(c)
  expect((await pedirRetirada(c.autor.cookie, c.sufixo)).statusCode).toBe(201)
  const pedido = (await estado(c.autor.cookie, c.sufixo)).pedido
  return { ...c, co, pedidoId: pedido?.id ?? '' }
}

describe('pedido de retirada', () => {
  it('o autor pede com motivo; coautor membro e editores são avisados e o pedido entra na linha do tempo', async () => {
    const c = await publicada()
    const co = await coautor(c)
    const antes = await estado(c.autor.cookie, c.sufixo)
    expect(antes).toMatchObject({ papel: 'autor', pedido: null, coautoresMembros: 1, coautoresSemConta: 1, situacaoPublicacao: 'normal' })

    const semMotivo = await pedirRetirada(c.autor.cookie, c.sufixo, { motivo: ' ', avisouCoautoresSemConta: true })
    expect(mensagens(semMotivo)).toContain('Escreva o motivo do pedido.')
    const semConfirmar = await pedirRetirada(c.autor.cookie, c.sufixo, { motivo: MOTIVO, avisouCoautoresSemConta: false })
    expect(semConfirmar.statusCode).toBe(400)
    expect(mensagens(semConfirmar)).toContain(CONFIRME_AVISO)

    expect((await pedirRetirada(c.autor.cookie, c.sufixo)).statusCode).toBe(201)
    const depois = await estado(c.autor.cookie, c.sufixo)
    expect(depois).toMatchObject({ souQuemPediu: true, possoManifestar: false, manifestacoes: null })
    expect(depois.pedido).toMatchObject({ situacao: 'aberto', motivo: MOTIVO, avisouCoautoresSemConta: true, decididoEm: null })
    const pedido = depois.pedido
    const dias = (Date.parse(pedido?.prazoManifestacao ?? '') - Date.parse(pedido?.pedidoEm ?? '')) / 86_400_000
    expect(Math.round(dias)).toBe(15)

    const avisoCo = (await avisosDe(co.id)).at(-1)
    expect(avisoCo).toMatchObject({ tipo: 'retirada_pedida', link: `/m/${c.id}/retirada` })
    expect(avisoCo?.texto).toMatch(/Você pode se manifestar até \d{2}\/\d{2}\/\d{4}\./)
    expect((await avisosDe(c.editor.id)).at(-1)).toMatchObject({ tipo: 'retirada_pedida' })
    expect((await eventosDe(c.id)).at(-1)).toEqual({ tipo: 'retirada_pedida', papel_ator: 'autor', motivo: MOTIVO })
    expect(await estado(co.cookie, c.sufixo)).toMatchObject({ possoManifestar: true, souQuemPediu: false })
  })

  it('não abre dois pedidos ao mesmo tempo, nem com dois pedidos simultâneos', async () => {
    const c = await publicada()
    await coautor(c)
    const respostas = await Promise.all([pedirRetirada(c.autor.cookie, c.sufixo), pedirRetirada(c.autor.cookie, c.sufixo)])
    expect(respostas.map((r) => r.statusCode).sort()).toEqual([201, 409])
    const repetido = await pedirRetirada(c.autor.cookie, c.sufixo)
    expect(repetido.statusCode).toBe(409)
    expect(mensagens(repetido)).toContain(PEDIDO_JA_ABERTO)
  })

  it('sem coautores membros, o pedido já fica pronto para o editor', async () => {
    const c = await publicada()
    expect((await pedirRetirada(c.autor.cookie, c.sufixo)).statusCode).toBe(201)
    const e = await estado(c.editor.cookie, c.sufixo)
    expect(e).toMatchObject({ papel: 'editor', manifestacoes: [] })
    expect(e.pedido?.situacao).toBe('pronto_para_decisao')
    expect((await eventosDe(c.id)).slice(-2).map((x) => x.tipo)).toEqual(['retirada_pedida', 'retirada_pronta_para_decisao'])
  })

  it('só autores e editores da revista veem o pedido; só o autor pede e só o editor decide', async () => {
    const c = await comPedido()
    const fora = await membro()
    const url = `/api/publicacoes/${c.sufixo}/retirada`
    expect((await pedir(fora.cookie, 'GET', url)).statusCode).toBe(404)
    expect((await pedir(admin.cookie, 'GET', url)).statusCode).toBe(404)
    expect((await pedir('', 'GET', url)).statusCode).toBe(401)
    for (const p of [c.editor, fora, admin]) expect((await pedirRetirada(p.cookie, c.sufixo)).statusCode).toBe(404)
    expect((await manifestar(fora.cookie, c.pedidoId)).statusCode).toBe(404)
    expect((await manifestar(c.editor.cookie, c.pedidoId)).statusCode).toBe(404)
    expect((await decidir(c.autor.cookie, c.pedidoId, { decisao: 'aceitar' })).statusCode).toBe(404)
    expect((await decidir(c.co.cookie, c.pedidoId, { decisao: 'aceitar' })).statusCode).toBe(404)
    for (const p of [fora, admin]) expect((await decidir(p.cookie, c.pedidoId, { decisao: 'aceitar' })).statusCode).toBe(404)
    const semFator = await membro(false)
    await dono.insertInto('editores_revista').values({ revista_id: c.revista.id, usuario_id: semFator.id, adicionado_por: admin.id }).execute()
    expect((await decidir(semFator.cookie, c.pedidoId, { decisao: 'aceitar' })).statusCode).toBe(403)
    expect((await pedir(c.editor.cookie, 'GET', `/api/publicacoes/2026.99999/retirada`)).statusCode).toBe(404)
  })
})

describe('manifestação dos coautores', () => {
  it('o coautor se manifesta uma vez; o editor vê o texto, o autor não, e o pedido fica pronto', async () => {
    const c = await comPedido()
    const cedo = await decidir(c.editor.cookie, c.pedidoId, { decisao: 'aceitar' })
    expect(cedo.statusCode).toBe(409)
    expect(mensagens(cedo).join(' ')).toMatch(/Os coautores podem se manifestar até \d{2}\/\d{2}\/\d{4}\./)
    expect(mensagens(await manifestar(c.autor.cookie, c.pedidoId))).toContain('Quem pediu a retirada não se manifesta sobre o próprio pedido.')
    expect(mensagens(await manifestar(c.co.cookie, c.pedidoId, ''))).toContain('Escreva a sua manifestação.')

    expect((await manifestar(c.co.cookie, c.pedidoId)).statusCode).toBe(201)
    const repetida = await manifestar(c.co.cookie, c.pedidoId, 'Mudei de ideia.')
    expect(repetida.statusCode).toBe(409)
    expect(mensagens(repetida)).toContain('Você já se manifestou sobre este pedido.')

    expect(await estado(c.co.cookie, c.sufixo)).toMatchObject({ minhaManifestacao: 'Concordo com a retirada fictícia.', possoManifestar: false, manifestacoes: null })
    expect((await estado(c.autor.cookie, c.sufixo)).manifestacoes).toBeNull()
    const doEditor = await estado(c.editor.cookie, c.sufixo)
    expect(doEditor.pedido?.situacao).toBe('pronto_para_decisao')
    expect(doEditor.manifestacoes?.map((m) => m.texto)).toEqual(['Concordo com a retirada fictícia.'])
    // O texto da manifestação vai só ao editor: o evento registra que ela houve, sem o texto.
    const eventos = await eventosDe(c.id)
    expect(eventos.slice(-2)).toEqual([
      { tipo: 'retirada_manifestacao', papel_ator: 'autor', motivo: null },
      { tipo: 'retirada_pronta_para_decisao', papel_ator: 'sistema', motivo: null },
    ])
    expect((await avisosDe(c.editor.id)).at(-1)).toMatchObject({ tipo: 'retirada_pronta_para_decisao' })
  })

  it('depois dos 15 dias o pedido fica pronto ao abrir, e quem não se manifestou não se manifesta mais', async () => {
    const c = await comPedido()
    await dono.updateTable('retiradas').set({ prazo_manifestacao_em: sql<Date>`now() - interval '1 minute'` }).where('id', '=', c.pedidoId).execute()
    const atrasado = await manifestar(c.co.cookie, c.pedidoId)
    expect(atrasado.statusCode).toBe(409)
    expect(mensagens(atrasado).join(' ')).toMatch(/O prazo para se manifestar terminou em \d{2}\/\d{2}\/\d{4}\./)
    expect((await estado(c.editor.cookie, c.sufixo)).pedido?.situacao).toBe('pronto_para_decisao')
    expect((await decidir(c.editor.cookie, c.pedidoId, { decisao: 'recusar', motivo: 'O erro fictício cabe numa correção.' })).statusCode).toBe(200)
  })
})

describe('decisão do editor', () => {
  it('aceitar tira o texto do ar, mantém registro e metadados e mostra o aviso com o motivo de quem pediu', async () => {
    const c = await comPedido()
    await manifestar(c.co.cookie, c.pedidoId)
    const registro = (await lerPublica(c.sufixo)).registro
    expect(await pagina(`/REQ/${c.sufixo}`)).toContain('<article')

    expect((await decidir(c.editor.cookie, c.pedidoId, { decisao: 'aceitar' })).statusCode).toBe(200)
    const p = await lerPublica(c.sufixo)
    expect(p).toMatchObject({ situacao: 'retirada', secoes: null, registro, retirada: { motivo: MOTIVO } })
    const html = await pagina(`/REQ/${c.sufixo}`)
    expect(html).not.toContain('<article')
    expect(html).toMatch(/Retirado a pedido do autor em \d{2}\/\d{2}\/\d{4}\. Motivo: Encontramos um erro fictício nos dados\./)
    expect(html).toContain(p.titulo)
    expect((await app.inject({ method: 'GET', url: `/api/publicacoes/${c.sufixo}/versoes/1` })).json()).toMatchObject({ secoes: null })

    const { n } = await dono
      .selectFrom('textos_publicados as t')
      .innerJoin('versoes_publicadas as v', 'v.id', 't.versao_publicada_id')
      .innerJoin('publicacoes as pub', 'pub.id', 'v.publicacao_id')
      .innerJoin('registros as r', 'r.id', 'pub.registro_id')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where(sql<boolean>`r.ano || '.' || lpad(r.numero::text, 5, '0') = ${c.sufixo}`)
      .executeTakeFirstOrThrow()
    expect(Number(n)).toBe(0)

    expect((await eventosDe(c.id)).at(-1)).toEqual({ tipo: 'retirada_aceita', papel_ator: 'editor', motivo: null })
    for (const pessoa of [c.autor, c.co]) expect((await avisosDe(pessoa.id)).at(-1)).toMatchObject({ tipo: 'retirada_aceita', link: `/m/${c.id}/retirada` })

    // Retirada é o fim: nada mais muda na publicação.
    expect(mensagens(await decidir(c.editor.cookie, c.pedidoId, { decisao: 'aceitar' }))).toContain('Este pedido já foi decidido.')
    expect((await pedirRetirada(c.autor.cookie, c.sufixo)).statusCode).toBe(409)
    expect((await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/retratacao`, { motivo: 'Tarde demais' })).statusCode).toBe(409)
    const corrigir = await pedir(c.editor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/correcao`, correcaoDe(p, { titulo: 'Outro título fictício' }))
    expect(corrigir.statusCode).toBe(409)
    expect(mensagens(corrigir)).toContain('Esta publicação foi retirada e não muda mais.')
  })

  it('recusar pede motivo, avisa os autores com ele e deixa pedir de novo depois', async () => {
    const c = await comPedido()
    await manifestar(c.co.cookie, c.pedidoId)
    expect(mensagens(await decidir(c.editor.cookie, c.pedidoId, { decisao: 'recusar', motivo: '' }))).toContain('Escreva o motivo da recusa.')
    expect((await decidir(c.editor.cookie, c.pedidoId, { decisao: 'recusar', motivo: 'O erro fictício cabe numa correção' })).statusCode).toBe(200)
    const e = await estado(c.autor.cookie, c.sufixo)
    expect(e.pedido).toMatchObject({ situacao: 'recusado', motivoDecisao: 'O erro fictício cabe numa correção' })
    expect(e.situacaoPublicacao).toBe('normal')
    expect((await avisosDe(c.autor.id)).at(-1)?.texto).toContain('Motivo: O erro fictício cabe numa correção.')
    expect((await eventosDe(c.id)).at(-1)).toEqual({ tipo: 'retirada_recusada', papel_ator: 'editor', motivo: 'O erro fictício cabe numa correção' })
    expect(await pagina(`/REQ/${c.sufixo}`)).toContain('<article')
    expect((await pedirRetirada(c.autor.cookie, c.sufixo)).statusCode).toBe(201)
  })
})

describe('rotina diária de retiradas', () => {
  it('fecha os 15 dias e avisa quem pediu e os admins uma vez só quando passa de 30 dias', async () => {
    const c = await comPedido()
    await dono
      .updateTable('retiradas')
      .set({ prazo_manifestacao_em: sql<Date>`now() - interval '16 days'`, prazo_decisao_em: sql<Date>`now() - interval '1 day'` })
      .where('id', '=', c.pedidoId)
      .execute()
    const primeira = await emTransacao(banco, null, atualizarRetiradas)
    expect(primeira.prontos).toBeGreaterThanOrEqual(1)
    expect(primeira.atrasados).toBeGreaterThanOrEqual(1)
    expect((await estado(c.editor.cookie, c.sufixo)).pedido?.situacao).toBe('pronto_para_decisao')
    const doAutor = (await avisosDe(c.autor.id)).filter((a) => a.tipo === 'retirada_prazo_vencido')
    expect(doAutor).toEqual([{ tipo: 'retirada_prazo_vencido', texto: expect.stringContaining('passou de 30 dias sem decisão') as string, link: `/m/${c.id}/retirada` }])
    const doAdmin = async () => (await avisosDe(admin.id)).filter((a) => a.tipo === 'retirada_prazo_vencido' && a.link === `/REQ/${c.sufixo}`)
    expect(await doAdmin()).toHaveLength(1)
    expect((await avisosDe(c.co.id)).filter((a) => a.tipo === 'retirada_prazo_vencido')).toEqual([])

    await emTransacao(banco, null, atualizarRetiradas)
    expect((await avisosDe(c.autor.id)).filter((a) => a.tipo === 'retirada_prazo_vencido')).toHaveLength(1)
    expect(await doAdmin()).toHaveLength(1)
    expect((await eventosDe(c.id)).filter((x) => x.tipo === 'retirada_prazo_vencido')).toEqual([{ tipo: 'retirada_prazo_vencido', papel_ator: 'sistema', motivo: null }])
    // O editor ainda decide depois do prazo.
    expect((await decidir(c.editor.cookie, c.pedidoId, { decisao: 'aceitar' })).statusCode).toBe(200)
  })
})

describe('o autor nunca recebe a identidade de revisor na retirada (AM-009)', () => {
  it('estado do pedido, decisão e avisos do autor; o revisor não vê o pedido', async () => {
    const c = await revisao.cenario()
    await revisao.aceitar(c, c.r1)
    await revisao.entregue(c, c.r1)
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'aceitar', mensagem: 'Aceito.' })).statusCode).toBe(200)
    const pub = await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/publicar`)
    const sufixo = (pub.json() as { sufixo: string }).sufixo
    expect((await pedir(c.r1.cookie, 'GET', `/api/publicacoes/${sufixo}/retirada`)).statusCode).toBe(404)
    expect((await pedirRetirada(c.r1.cookie, sufixo)).statusCode).toBe(404)
    expect((await pedirRetirada(c.autor.cookie, sufixo)).statusCode).toBe(201)
    const pedidoId = (await estado(c.autor.cookie, sufixo)).pedido?.id ?? ''
    expect((await manifestar(c.r1.cookie, pedidoId)).statusCode).toBe(404)
    // Matriz do TRD: o revisor não decide a retirada, não corrige e não retrata a publicação.
    expect((await decidir(c.r1.cookie, pedidoId, { decisao: 'aceitar' })).statusCode).toBe(404)
    expect((await pedir(c.r1.cookie, 'POST', `/api/publicacoes/${sufixo}/correcao`, correcaoDe(await lerPublica(sufixo), { titulo: 'Título do revisor' }))).statusCode).toBe(404)
    expect((await pedir(c.r1.cookie, 'POST', `/api/publicacoes/${sufixo}/retratacao`, { motivo: 'Motivo do revisor' })).statusCode).toBe(404)
    expect((await decidir(c.editor.cookie, pedidoId, { decisao: 'recusar', motivo: 'Recusa fictícia.' })).statusCode).toBe(200)
    const tudo = JSON.stringify(await estado(c.autor.cookie, sufixo)) + JSON.stringify(await avisosDe(c.autor.id))
    for (const segredo of [c.r1.id, c.r2.id, c.r1.email, c.r2.email, 'Rita Revisora', 'Rui Revisor', 'Nota confidencial']) expect(tudo).not.toContain(segredo)
  })
})
