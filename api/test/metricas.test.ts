// Métricas de uso sem cookie (ADR-008; fluxos, Analytics; PRD seção 2): contagens do processo, da página pública
// e a pergunta de transparência. Cada teste cria a própria revista, então as contagens não se misturam.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { PainelMetricas } from '@poc/compartilhado/metricas.ts'
import { ehRobo, origemDe } from '../src/metricas/contar.ts'
import { adminLogado, bancoDeTeste, bancoDono, comOrigem, ORIGEM, pedidoDe, servidorDeTeste } from './ajudantes.ts'
import { manuscritoCompleto } from './manuscrito-de-teste.ts'
import { ajudantesDePublicacao } from './publicacao-de-teste.ts'
import { ajudantesDeRevisao, type Cenario } from './revisao-de-teste.ts'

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
const { membro, cenario, aceitar, convidar, entregue } = revisao

const NAVEGADOR = 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0'

async function painel(cookie: string, sigla: string): Promise<PainelMetricas> {
  const r = await pedir(cookie, 'GET', `/api/revistas/${sigla}/metricas`)
  expect(r.statusCode).toBe(200)
  return r.json() as PainelMetricas
}

const linhas = (revistaId: string) =>
  dono.selectFrom('metricas_diarias').select(['tipo', 'detalhe', 'contagem', 'registro_id']).where('revista_id', '=', revistaId).orderBy('tipo').orderBy('detalhe').execute()

const abrir = (sufixo: string, headers: Record<string, string>, extensao = '') => app.inject({ method: 'GET', url: `/REQ/${sufixo}${extensao}`, headers })
const eventoPublico = (corpo: Record<string, unknown>, headers: Record<string, string> = comOrigem) => app.inject({ method: 'POST', url: '/api/publico/metricas', headers, payload: corpo })

async function decidido(c: Cenario) {
  await aceitar(c, c.r1)
  await aceitar(c, c.r2)
  await entregue(c, c.r1)
  await entregue(c, c.r2)
  expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'revisao_maior', mensagem: 'Revise o controle fictício.' })).statusCode).toBe(200)
}

function textoNovo() {
  const { titulo, resumo, palavrasChave, declaracaoConflito, resumoSimples, secoes } = manuscritoCompleto()
  return { titulo, resumo, palavrasChave, declaracaoConflito, resumoSimples, secoes: secoes.map((s) => (s.chave === 'introducao' ? { ...s, texto: 'Texto revisto da Introdução, agora com o controle fictício pedido.' } : s)) }
}
const alterei = (ponto: string) => ({ ponto, acao: 'alterei', texto: 'Incluí o controle.', secao: 'introducao', trecho: 'agora com o controle fictício' })

describe('contagens do processo editorial', () => {
  it('submissão, etapas, convites, pareceres no prazo e atrasados, decisão e carta com pontos sem resposta', async () => {
    const c = await cenario()
    const recusou = await membro(false)
    expect((await pedir(c.editor.cookie, 'POST', `/api/revistas/${c.revista.sigla}/membros`, { email: recusou.email, papel: 'revisor' })).statusCode).toBe(201)
    const cid = await convidar(c, recusou)
    expect((await pedir(recusou.cookie, 'POST', `/api/revisoes/${cid}/resposta`, { aceitar: false, motivo: 'Sem tempo fictício.' })).statusCode).toBe(204)
    await aceitar(c, c.r1)
    const cidR2 = await aceitar(c, c.r2)
    await entregue(c, c.r1)
    // O prazo do R2 já passou quando ele entrega: o parecer conta como atrasado, sem nada vencer sozinho.
    await dono.updateTable('convites_revisao').set({ prazo_parecer_em: new Date(Date.now() - 60_000) }).where('id', '=', cidR2).execute()
    await entregue(c, c.r2)
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/decisao`, { decisao: 'revisao_maior', mensagem: 'Revise.' })).statusCode).toBe(200)
    expect((await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/versoes`, { resumoMudancas: 'Sem mudanças no texto.', confirmarAvisos: true })).statusCode).toBe(201)

    const p = await painel(c.editor.cookie, c.revista.sigla)
    expect(p).toMatchObject({
      submetidos: 1,
      convites: { aceitos: 2, recusados: 1 },
      pareceres: { noPrazo: 1, atrasados: 1 },
      cartas: { enviadas: 1, comPontoSemResposta: 1, comPontoLigado: 0 },
      transparencia: { sim: 0, nao: 0 },
    })
    const etapas = (await linhas(c.revista.id)).filter((l) => l.tipo === 'etapa_mudou').map((l) => l.detalhe)
    expect(etapas.sort()).toEqual(['decisao_editor>revisao_autor', 'em_revisao>decisao_editor', 'revisao_autor>em_revisao', 'submetido>triagem', 'triagem>em_revisao'])
    expect((await linhas(c.revista.id)).find((l) => l.tipo === 'decisao_tomada')).toMatchObject({ detalhe: 'revisao_maior', contagem: 1 })
  })

  it('carta com todos os pontos respondidos e ligados a uma mudança conta para a meta de mudanças rastreadas', async () => {
    const c = await cenario()
    await decidido(c)
    const guardada = await pedir(c.autor.cookie, 'PUT', `/api/manuscritos/${c.id}/carta`, { texto: textoNovo(), respostas: [alterei('R1.1'), alterei('R2.1')] })
    expect(guardada.statusCode).toBe(200)
    expect((await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/versoes`, { resumoMudancas: 'Incluí o controle fictício.', confirmarAvisos: true })).statusCode).toBe(201)
    expect((await painel(c.editor.cookie, c.revista.sigla)).cartas).toEqual({ enviadas: 1, comPontoSemResposta: 0, comPontoLigado: 1 })
  })

  it('nenhuma contagem guarda quem agiu: só dia, revista, registro, tipo, detalhe e número', async () => {
    const c = await cenario()
    const colunas = Object.keys((await dono.selectFrom('metricas_diarias').selectAll().where('revista_id', '=', c.revista.id).executeTakeFirstOrThrow()) as object)
    expect(colunas.sort()).toEqual(['contagem', 'detalhe', 'dia', 'id', 'registro_id', 'revista_id', 'tipo'])
    const textos = (await linhas(c.revista.id)).map((l) => `${l.tipo} ${l.detalhe ?? ''}`).join(' ')
    for (const pessoa of [c.autor, c.editor]) {
      expect(textos).not.toContain(pessoa.id)
      expect(textos).not.toContain(pessoa.email)
    }
  })
})

describe('página pública do registro', () => {
  it('conta aberturas por origem e downloads de referência, sem contar robôs', async () => {
    const c = await publicacao.publicada()
    expect((await abrir(c.sufixo, { 'user-agent': NAVEGADOR, referer: 'https://www.google.com/search?q=fict' })).statusCode).toBe(200)
    await abrir(c.sufixo, { 'user-agent': NAVEGADOR, referer: 'https://t.co/abc' })
    await abrir(c.sufixo, { 'user-agent': NAVEGADOR, referer: `${ORIGEM}/r/${c.revista.sigla}` })
    await abrir(c.sufixo, { 'user-agent': NAVEGADOR })
    await abrir(c.sufixo, { 'user-agent': NAVEGADOR, referer: 'https://blog.exemplo.test/post' })
    await abrir(c.sufixo, { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' })
    expect((await abrir(c.sufixo, { 'user-agent': NAVEGADOR }, '.bib')).statusCode).toBe(200)
    expect((await abrir('2099.99999', { 'user-agent': NAVEGADOR })).statusCode).toBe(404)

    const p = await painel(c.editor.cookie, c.revista.sigla)
    expect(p.aberturas).toEqual({ direto: 2, buscador: 1, rede_social: 1, outro: 1 })
    expect(p.citacoes).toEqual({ copiadas: 0, baixadas: 1 })
    expect(p.publicacoes).toEqual({ emitidas: 1, comResumoSimples: 1, compartilhadas: 0 })
  })

  it('a página manda o registro e o formato para o script, e o script conta cópias e compartilhamentos', async () => {
    const c = await publicacao.publicada()
    const html = (await abrir(c.sufixo, { 'user-agent': NAVEGADOR })).body
    expect(html).toContain(`data-registro="${c.sufixo}" data-formato="abnt"`)
    expect(html).toContain(`id="compartilhar" data-titulo=`)
    expect((await eventoPublico({ evento: 'citacao_copiada', registro: c.sufixo, detalhe: 'abnt' })).statusCode).toBe(204)
    expect((await eventoPublico({ evento: 'link_compartilhado', registro: c.sufixo, detalhe: 'menu' })).statusCode).toBe(204)
    expect((await eventoPublico({ evento: 'link_compartilhado', registro: c.sufixo, detalhe: 'copiar' })).statusCode).toBe(204)
    // Registro que não existe é aceito e não grava nada.
    expect((await eventoPublico({ evento: 'citacao_copiada', registro: '2099.99999', detalhe: 'apa' })).statusCode).toBe(204)

    const p = await painel(c.editor.cookie, c.revista.sigla)
    expect(p.citacoes.copiadas).toBe(1)
    expect(p.publicacoes.compartilhadas).toBe(1)
    const registroId = (await dono.selectFrom('publicacoes').select('registro_id').where('manuscrito_id', '=', c.id).executeTakeFirstOrThrow()).registro_id
    const compartilhamentos = (await linhas(c.revista.id)).filter((l) => l.tipo === 'link_compartilhado')
    expect(compartilhamentos.map((l) => [l.detalhe, l.contagem, l.registro_id])).toEqual([
      ['copiar', 1, registroId],
      ['menu', 1, registroId],
    ])
  })

  it('evento público fora do formato é recusado, e sem a origem do app também', async () => {
    const c = await publicacao.publicada()
    for (const corpo of [
      { evento: 'registro_aberto', registro: c.sufixo, detalhe: 'direto' },
      { evento: 'citacao_copiada', registro: c.sufixo, detalhe: 'vancouver' },
      { evento: 'citacao_copiada', registro: '../x', detalhe: 'abnt' },
      { evento: 'citacao_copiada', registro: c.sufixo, detalhe: 'abnt', pessoa: 'a@b.test' },
    ]) {
      expect((await eventoPublico(corpo)).statusCode).toBe(400)
    }
    expect((await eventoPublico({ evento: 'citacao_copiada', registro: c.sufixo, detalhe: 'abnt' }, { origin: 'https://outro.test' })).statusCode).toBe(403)
    expect((await painel(c.editor.cookie, c.revista.sigla)).citacoes.copiadas).toBe(0)
  })
})

describe('pergunta de transparência', () => {
  it('aparece ao autor do manuscrito publicado, aceita uma resposta só e vira contagem', async () => {
    const c = await publicacao.publicada()
    const ler = async (cookie: string) => (await pedir(cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { perguntarTransparencia: boolean }
    expect((await ler(c.autor.cookie)).perguntarTransparencia).toBe(true)
    expect((await ler(c.editor.cookie)).perguntarTransparencia).toBe(false)
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/transparencia`, { resposta: 'nao' })).statusCode).toBe(404)
    expect((await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/transparencia`, { resposta: 'talvez' })).statusCode).toBe(400)
    expect((await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/transparencia`, { resposta: 'sim' })).statusCode).toBe(204)
    expect((await ler(c.autor.cookie)).perguntarTransparencia).toBe(false)
    const deNovo = await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/transparencia`, { resposta: 'nao' })
    expect(deNovo.statusCode).toBe(409)
    expect((await painel(c.editor.cookie, c.revista.sigla)).transparencia).toEqual({ sim: 1, nao: 0 })
  })

  it('antes de Publicado ou Recusado não dá para responder', async () => {
    const c = await cenario()
    expect(((await pedir(c.autor.cookie, 'GET', `/api/manuscritos/${c.id}`)).json() as { perguntarTransparencia: boolean }).perguntarTransparencia).toBe(false)
    expect((await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/transparencia`, { resposta: 'sim' })).statusCode).toBe(409)
  })

  it('manuscrito recusado na triagem também pergunta', async () => {
    const c = await cenario()
    expect((await pedir(c.editor.cookie, 'POST', `/api/manuscritos/${c.id}/triagem`, { acao: 'recusar', motivo: 'Fora do escopo fictício.' })).statusCode).toBe(200)
    expect((await pedir(c.autor.cookie, 'POST', `/api/manuscritos/${c.id}/transparencia`, { resposta: 'nao' })).statusCode).toBe(204)
    expect((await painel(c.editor.cookie, c.revista.sigla)).transparencia).toEqual({ sim: 0, nao: 1 })
  })
})

describe('publicação e retirada', () => {
  it('contam publicação emitida, retirada pedida e decidida', async () => {
    const c = await publicacao.publicada()
    expect((await pedir(c.autor.cookie, 'POST', `/api/publicacoes/${c.sufixo}/retirada`, { motivo: 'Erro fictício nos dados', avisouCoautoresSemConta: true })).statusCode).toBe(201)
    const pedido = ((await pedir(c.autor.cookie, 'GET', `/api/publicacoes/${c.sufixo}/retirada`)).json() as { pedido: { id: string } }).pedido
    expect((await pedir(c.editor.cookie, 'POST', `/api/retiradas/${pedido.id}/decisao`, { decisao: 'recusar', motivo: 'O erro fictício não muda o resultado.' })).statusCode).toBe(200)
    const p = await painel(c.editor.cookie, c.revista.sigla)
    expect(p.retiradas).toEqual({ pedidas: 1, aceitas: 0, recusadas: 1 })
    expect(p.publicacoes.emitidas).toBe(1)
  })
})

describe('quem vê o painel (matriz do TRD)', () => {
  it('editor da revista e admin veem; outro membro, editor de outra revista e quem não entrou, não', async () => {
    const c = await cenario()
    const outro = await membro(false)
    const outraRevista = await cenario()
    expect((await pedir(admin.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas`)).statusCode).toBe(200)
    expect((await pedir(outro.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas`)).statusCode).toBe(404)
    expect((await pedir(c.autor.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas`)).statusCode).toBe(404)
    expect((await pedir(outraRevista.editor.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas`)).statusCode).toBe(404)
    expect((await pedir(admin.cookie, 'GET', '/api/revistas/TNAOEXISTE/metricas')).statusCode).toBe(404)
    expect((await app.inject({ method: 'GET', url: `/api/revistas/${c.revista.sigla}/metricas` })).statusCode).toBe(401)
    expect((await pedir(c.editor.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas?dias=0`)).statusCode).toBe(400)
  })

  it('editor ou admin sem segundo fator recebe 403', async () => {
    const c = await cenario()
    await dono.updateTable('usuarios').set({ segundo_fator_ativo: false }).where('id', '=', c.editor.id).execute()
    expect((await pedir(c.editor.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas`)).statusCode).toBe(403)
    const adminSemFator = await membro(false)
    await dono.updateTable('usuarios').set({ papel: 'admin' }).where('id', '=', adminSemFator.id).execute()
    expect((await pedir(adminSemFator.cookie, 'GET', `/api/revistas/${c.revista.sigla}/metricas`)).statusCode).toBe(403)
  })

  it('o período padrão é de 90 dias e conta o dia de hoje', async () => {
    const c = await cenario()
    await dono.insertInto('metricas_diarias').values({ dia: '2000-01-01', revista_id: c.revista.id, tipo: 'manuscrito_submetido', contagem: 5 }).execute()
    const p = await painel(c.editor.cookie, c.revista.sigla)
    expect(p.submetidos).toBe(1)
    const dias = (Date.parse(p.ate) - Date.parse(p.desde)) / 86_400_000
    expect(dias).toBe(89)
  })
})

describe('origem de quem abre a página', () => {
  it('classifica buscador, rede social, o próprio app e o resto, sem guardar o endereço', () => {
    expect(origemDe(undefined, ORIGEM)).toBe('direto')
    expect(origemDe('não é endereço', ORIGEM)).toBe('direto')
    expect(origemDe(`${ORIGEM}/manuscritos`, ORIGEM)).toBe('direto')
    expect(origemDe('https://www.google.com.br/', ORIGEM)).toBe('buscador')
    expect(origemDe('https://scholar.google.com/', ORIGEM)).toBe('buscador')
    expect(origemDe('https://duckduckgo.com/', ORIGEM)).toBe('buscador')
    expect(origemDe('https://l.facebook.com/l.php', ORIGEM)).toBe('rede_social')
    expect(origemDe('https://www.linkedin.com/feed', ORIGEM)).toBe('rede_social')
    expect(origemDe('https://bsky.app/profile/x', ORIGEM)).toBe('rede_social')
    expect(origemDe('https://notgoogle.example.test/', ORIGEM)).toBe('outro')
    expect(origemDe('https://xt.co/', ORIGEM)).toBe('outro')
  })

  it('reconhece robôs e pedidos sem navegador', () => {
    expect(ehRobo(undefined)).toBe(true)
    expect(ehRobo('Googlebot/2.1')).toBe(true)
    expect(ehRobo('facebookexternalhit/1.1 Preview')).toBe(true)
    expect(ehRobo(NAVEGADOR)).toBe(false)
  })
})

describe('teto de eventos da página pública', () => {
  it('passado o teto por endereço, os eventos são aceitos e não contam', async () => {
    const c = await publicacao.publicada()
    for (let i = 0; i < 65; i++) await eventoPublico({ evento: 'citacao_copiada', registro: c.sufixo, detalhe: 'apa' })
    const copiadas = (await painel(c.editor.cookie, c.revista.sigla)).citacoes.copiadas
    expect(copiadas).toBeGreaterThan(0)
    expect(copiadas).toBeLessThan(65)
  })
})
