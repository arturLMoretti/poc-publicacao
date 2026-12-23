// Meus dados (RF-029 a RF-032; FL-017, FL-018; AM-006, AM-023): ver, corrigir, exportar e excluir a conta. Só o
// titular alcança os próprios dados; baixar o arquivo e excluir pedem a senha.
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { MENSAGEM_EXPORTACAO_EM_PREPARO, MENSAGEM_EXPORTACAO_PEDIDA, type Exportacao, type MeusDados, REVISOR_REMOVIDO } from '@poc/compartilhado/meus-dados.ts'
import { apagarExportacoesVencidas, gerarExportacoesPendentes, PASTA_EXPORTACOES_PADRAO } from '../src/conta/exportacao.ts'
import { adminLogado, bancoDeTeste, bancoDono, comOrigem, pedidoDe, revistaDeTeste, SENHA, servidorDeTeste } from './ajudantes.ts'
import { manuscritoCompleto } from './manuscrito-de-teste.ts'
import { ajudantesDePublicacao } from './publicacao-de-teste.ts'
import { ajudantesDeRevisao, type Pessoa } from './revisao-de-teste.ts'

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

const pub = ajudantesDePublicacao(() => ({ app, banco, dono, admin, pedir }))
const rev = ajudantesDeRevisao(() => ({ app, banco, dono, admin, pedir }))
const { membro, mensagens, avisosDe } = rev

const dados = async (p: Pessoa) => {
  const r = await pedir(p.cookie, 'GET', '/api/eu/dados')
  expect(r.statusCode).toBe(200)
  return r.json() as MeusDados
}
const situacaoExportacao = async (p: Pessoa) => (await pedir(p.cookie, 'GET', '/api/eu/exportacao')).json() as Exportacao
const baixar = (p: Pessoa, senha = SENHA) => pedir(p.cookie, 'POST', '/api/eu/exportacao/arquivo', { senha })
const excluir = (p: Pessoa, corpo: Record<string, unknown> = { senha: SENHA, confirmo: true }) => pedir(p.cookie, 'DELETE', '/api/eu', corpo)

// O arquivo sai fora do pedido HTTP; o teste espera ficar pronto.
async function exportacaoPronta(p: Pessoa) {
  expect((await pedir(p.cookie, 'POST', '/api/eu/exportacao')).json()).toEqual({ mensagem: MENSAGEM_EXPORTACAO_PEDIDA })
  for (let i = 0; i < 50; i += 1) {
    const e = await situacaoExportacao(p)
    if (e.situacao !== 'pedida') return e
    await new Promise((pronto) => setTimeout(pronto, 100))
  }
  throw new Error('exportação não ficou pronta')
}
const arquivoDe = async (usuarioId: string) =>
  (await dono.selectFrom('exportacoes_dados').select('caminho_arquivo').where('usuario_id', '=', usuarioId).executeTakeFirstOrThrow()).caminho_arquivo ?? ''
// eslint-disable-next-line security/detect-non-literal-fs-filename -- nome aleatório lido do banco de teste, na pasta fixa.
const estado = (nome: string) => stat(join(PASTA_EXPORTACOES_PADRAO, nome))
const existe = (nome: string) => estado(nome).then(() => true, () => false)

// Um membro que revisou (com parecer entregue e declaração) e é coautor de uma publicação.
async function revisorEAutor() {
  const c = await rev.cenario()
  await rev.aceitar(c, c.r1)
  await rev.entregue(c, c.r1)
  const p = await pub.publicada()
  await dono.insertInto('acesso').values({ manuscrito_id: p.id, usuario_id: c.r1.id, papel: 'autor', concedido_por: p.autor.id }).execute()
  return { c, p }
}

describe('acessar meus dados (RF-029)', () => {
  it('quem revisou e publicou vê as duas listas e as declarações de conflito', async () => {
    const { c, p } = await revisorEAutor()
    const d = await dados(c.r1)
    expect(d.perfil).toMatchObject({ nome: 'Rita Revisora Sigilosa', email: c.r1.email, papel: 'membro' })
    expect(d.autorias).toEqual([expect.objectContaining({ manuscritoId: p.id, etapa: 'publicado', registro: p.sufixo, situacaoPublicacao: 'normal', comoAutor: null })])
    expect(d.revisoes).toEqual([expect.objectContaining({ rodada: 1, situacao: 'aceito', recomendacao: 'revisao_maior', revista: { sigla: c.revista.sigla, nome: c.revista.nome } })])
    expect(d.revisoes[0]?.parecerEntregueEm).not.toBeNull()
    expect(d.declaracoes).toEqual([expect.objectContaining({ temConflito: false, descricao: null })])
    expect(JSON.stringify(d)).not.toContain('Nota confidencial')
  })

  it('o autor vê o nome como está na lista de autores; o editor vê as revistas que edita', async () => {
    const p = await pub.publicada()
    expect((await dados(p.autor)).autorias[0]?.comoAutor).toEqual({ nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '0000-0002-1825-0097' })
    expect((await dados(p.editor)).editorDe).toEqual([{ sigla: p.revista.sigla, nome: p.revista.nome }])
  })

  it('sem sessão é 401 em todas as rotas', async () => {
    const corpos = new Map<string, object>([
      ['PATCH /api/eu', { nome: 'Nome Fictício', afiliacao: '', orcid: '' }],
      ['POST /api/eu/correcao-autoria', { registro: '2026.00001', descricao: 'Descrição fictícia longa.' }],
      ['POST /api/eu/exportacao/arquivo', { senha: SENHA }],
      ['DELETE /api/eu', { senha: SENHA, confirmo: true }],
    ])
    for (const rota of ['GET /api/eu/dados', 'PATCH /api/eu', 'POST /api/eu/correcao-autoria', 'GET /api/eu/exportacao', 'POST /api/eu/exportacao', 'POST /api/eu/exportacao/arquivo', 'DELETE /api/eu']) {
      const [method = 'GET', url = ''] = rota.split(' ')
      const r = await app.inject({ method: method as 'GET', url, headers: comOrigem, ...(corpos.has(rota) ? { payload: corpos.get(rota) } : {}) })
      expect(r.statusCode, rota).toBe(401)
    }
  })
})

describe('corrigir meus dados (RF-030)', () => {
  it('corrigida a afiliação, a próxima versão de um manuscrito não publicado já sai corrigida', async () => {
    const autor = await membro(false)
    const editor = await membro()
    const revista = await revistaDeTeste(app, admin.cookie, [editor.id])
    const { id } = (await pedir(autor.cookie, 'POST', '/api/manuscritos', { sigla: revista.sigla, titulo: 'Título provisório fictício' })).json() as { id: string }
    expect((await pedir(autor.cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, manuscritoCompleto())).statusCode).toBe(200)

    const corrigir = await pedir(autor.cookie, 'PATCH', '/api/eu', { nome: 'Ana Autora Fictícia', afiliacao: 'Instituto Novo Fictício', orcid: '' })
    expect(corrigir.statusCode).toBe(204)
    expect((await dados(autor)).perfil).toMatchObject({ nome: 'Ana Autora Fictícia', afiliacao: 'Instituto Novo Fictício', orcid: null })

    expect((await pedir(autor.cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })).statusCode).toBe(200)
    const v1 = await dono.selectFrom('versoes').select('autores').where('manuscrito_id', '=', id).executeTakeFirstOrThrow()
    expect(v1.autores).toEqual(expect.arrayContaining([expect.objectContaining({ nome: 'Ana Autora Fictícia', afiliacao: 'Instituto Novo Fictício', orcid: null })]))
  })

  it('campo a mais no PATCH /api/eu, como papel, recebe 400 e nada muda (AM-012)', async () => {
    const p = await membro()
    const antes = (await dados(p)).perfil
    const r = await pedir(p.cookie, 'PATCH', '/api/eu', { nome: 'Nome Trocado Fictício', afiliacao: '', orcid: '', papel: 'admin' })
    expect(r.statusCode).toBe(400)
    expect(r.json()).toMatchObject({ codigo: 'entrada_invalida', campos: [{ campo: 'corpo', mensagem: 'Campo não aceito: papel.' }] })
    expect((await dados(p)).perfil).toEqual(antes)
    expect(antes.papel).toBe('membro')
  })

  it('depois de publicada, a autoria não muda pelo perfil; o nome vazio é recusado', async () => {
    const p = await pub.publicada()
    expect(mensagens(await pedir(p.autor.cookie, 'PATCH', '/api/eu', { nome: ' ', afiliacao: '', orcid: '' })).length).toBeGreaterThan(0)
    expect((await pedir(p.autor.cookie, 'PATCH', '/api/eu', { nome: 'Ana Renomeada Fictícia', afiliacao: '', orcid: '' })).statusCode).toBe(204)
    expect((await dados(p.autor)).autorias[0]?.comoAutor?.nome).toBe('Ana Autora Fictícia')
    expect((await pub.lerPublica(p.sufixo)).autores[0]?.nome).toBe('Ana Autora Fictícia')
  })

  it('o pedido de correção da autoria vai ao editor e fica na linha do tempo; a correção publicada o atende', async () => {
    const p = await pub.publicada()
    const descricao = 'Meu nome saiu sem o segundo sobrenome fictício.'
    const r = await pedir(p.autor.cookie, 'POST', '/api/eu/correcao-autoria', { registro: p.sufixo, descricao })
    expect(r.statusCode).toBe(200)
    expect((r.json() as { mensagem: string }).mensagem).toContain('Pedido de correção enviado ao editor')
    expect((await avisosDe(p.editor.id)).at(-1)).toMatchObject({ tipo: 'correcao_autoria_pedida', link: `/m/${p.id}` })
    expect(await pub.eventosDe(p.id)).toContainEqual({ tipo: 'correcao_autoria_pedida', papel_ator: 'autor', motivo: descricao })
    expect(mensagens(await pedir(p.autor.cookie, 'POST', '/api/eu/correcao-autoria', { registro: p.sufixo, descricao: 'curto' }))).toEqual(['Diga o que precisa mudar na autoria.'])

    const outro = await membro(false)
    expect((await pedir(outro.cookie, 'POST', '/api/eu/correcao-autoria', { registro: p.sufixo, descricao })).statusCode).toBe(404)

    const publicacao = await pub.lerPublica(p.sufixo)
    const autores = publicacao.autores.map((a, i) => (i === 0 ? { ...a, nome: 'Ana Autora Sobrenome Fictícia' } : a))
    expect((await pedir(p.editor.cookie, 'POST', `/api/publicacoes/${p.sufixo}/correcao`, pub.correcaoDe(publicacao, { autores }))).statusCode).toBe(201)
    const pedido = await dono.selectFrom('pedidos_correcao_autoria').select(['situacao', 'resolvido_por', 'versao_publicada_id']).where('pedido_por', '=', p.autor.id).executeTakeFirstOrThrow()
    expect(pedido).toMatchObject({ situacao: 'atendido', resolvido_por: p.editor.id })
    expect(pedido.versao_publicada_id).not.toBeNull()
  })
})

describe('exportar meus dados (RF-031, AM-023)', () => {
  it('o arquivo fica pronto, avisa a pessoa e só sai com a senha, como JSON com os dados dela', async () => {
    const { c } = await revisorEAutor()
    expect(await situacaoExportacao(c.r1)).toEqual({ situacao: null, pedidaEm: null, prontaEm: null, expiraEm: null })
    const e = await exportacaoPronta(c.r1)
    expect(e.situacao).toBe('pronta')
    expect((Date.parse(e.expiraEm ?? '') - Date.parse(e.prontaEm ?? '')) / 86_400_000).toBe(7)
    expect((await avisosDe(c.r1.id)).at(-1)).toMatchObject({ tipo: 'exportacao_pronta', link: '/meus-dados' })

    const nome = await arquivoDe(c.r1.id)
    expect(nome).toMatch(/^[0-9a-f]{32}\.json$/)
    expect((await estado(nome)).mode & 0o777).toBe(0o600)

    expect((await baixar(c.r1, 'senha errada de teste')).statusCode).toBe(400)
    const r = await baixar(c.r1)
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-disposition']).toBe('attachment; filename="meus-dados.json"')
    expect(r.headers['cache-control']).toBe('no-store')
    const arquivo = r.json() as MeusDados & { pareceres: { recomendacao: string; pontos: unknown[] }[]; versoes: unknown[]; avisos: unknown[] }
    expect(arquivo.perfil.email).toBe(c.r1.email)
    expect(arquivo.pareceres).toEqual([expect.objectContaining({ recomendacao: 'revisao_maior', pontos: [expect.objectContaining({ texto: 'Explique melhor este trecho fictício.' })] })])
    expect(arquivo.versoes.length).toBeGreaterThan(0)
    expect(JSON.stringify(arquivo)).not.toContain('Nota confidencial')
  })

  it('outro membro não baixa o arquivo de ninguém; um pedido por vez', async () => {
    const dona = await membro(false)
    await exportacaoPronta(dona)
    const outro = await membro(false)
    expect((await baixar(outro)).statusCode).toBe(404)

    await dono.insertInto('exportacoes_dados').values({ usuario_id: outro.id }).execute()
    const repetido = await pedir(outro.cookie, 'POST', '/api/eu/exportacao')
    expect(repetido.statusCode).toBe(409)
    expect(mensagens(repetido)).toEqual([MENSAGEM_EXPORTACAO_EM_PREPARO])
  })

  it('pedir de novo troca o arquivo; o vencido não baixa e sai da pasta 7 dias depois', async () => {
    const p = await membro(false)
    await exportacaoPronta(p)
    const primeiro = await arquivoDe(p.id)
    await exportacaoPronta(p)
    expect(await existe(primeiro)).toBe(false)
    const segundo = await arquivoDe(p.id)
    expect(await existe(segundo)).toBe(true)

    await dono.updateTable('exportacoes_dados').set({ expira_em: new Date(Date.now() - 1000) }).where('usuario_id', '=', p.id).execute()
    expect((await baixar(p)).statusCode).toBe(404)
    expect(await apagarExportacoesVencidas(banco, PASTA_EXPORTACOES_PADRAO)).toBeGreaterThanOrEqual(1)
    expect(await existe(segundo)).toBe(false)
    expect(await situacaoExportacao(p)).toMatchObject({ situacao: null })
  })

  it('se não der para gravar o arquivo, o pedido fica como falhou e a pessoa é avisada', async () => {
    const p = await membro(false)
    await dono.insertInto('exportacoes_dados').values({ usuario_id: p.id, pedida_em: new Date('2026-01-01T00:00:00Z') }).execute()
    await expect(gerarExportacoesPendentes(banco, '/proc/sem-permissao')).rejects.toThrow()
    expect((await situacaoExportacao(p)).situacao).toBe('falhou')
    expect((await avisosDe(p.id)).at(-1)).toMatchObject({ tipo: 'exportacao_falhou', link: '/meus-dados' })
  })
})

describe('excluir minha conta (RF-032, FL-018, AM-006)', () => {
  it('pede a senha e a confirmação; cinco senhas erradas barram por um tempo', async () => {
    const p = await membro(false)
    expect((await excluir(p, { senha: SENHA, confirmo: false })).statusCode).toBe(400)
    for (let i = 0; i < 5; i += 1) expect((await excluir(p, { senha: 'senha errada de teste', confirmo: true })).statusCode).toBe(400)
    expect((await excluir(p)).statusCode).toBe(429)
    expect((await pedir(p.cookie, 'GET', '/api/eu')).statusCode).toBe(200)
  })

  it('autor com manuscrito em revisão: o manuscrito e as versões somem, o editor é avisado e a sessão cai', async () => {
    const c = await rev.cenario()
    const r = await excluir(c.autor)
    expect(r.statusCode).toBe(204)
    expect([r.headers['set-cookie']].flat().join(';')).toContain('__Host-req.session_token=; Path=/; Max-Age=0')
    expect(await dono.selectFrom('manuscritos').select('id').where('id', '=', c.id).executeTakeFirst()).toBeUndefined()
    expect(await dono.selectFrom('versoes').select('id').where('manuscrito_id', '=', c.id).execute()).toEqual([])
    expect((await avisosDe(c.editor.id)).at(-1)).toMatchObject({ tipo: 'manuscrito_expurgado' })
    expect(await dono.selectFrom('usuarios').select(['nome', 'email', 'papel']).where('id', '=', c.autor.id).executeTakeFirstOrThrow()).toEqual({ nome: null, email: null, papel: 'removido' })
    expect((await pedir(c.autor.cookie, 'GET', '/api/eu')).statusCode).toBe(401)
  })

  it('revisor com parecer entregue: o parecer continua, como "Revisor removido"', async () => {
    const c = await rev.cenario()
    await rev.aceitar(c, c.r1)
    await rev.entregue(c, c.r1)
    expect((await excluir(c.r1)).statusCode).toBe(204)
    const visao = (await pedir(c.editor.cookie, 'GET', `/api/manuscritos/${c.id}/revisao`)).json() as { convites: { revisor: { nome: string }; parecer: { recomendacao: string } | null }[] }
    expect(visao.convites[0]?.revisor.nome).toBe(REVISOR_REMOVIDO)
    expect(visao.convites[0]?.parecer?.recomendacao).toBe('revisao_maior')
    expect(JSON.stringify(visao)).not.toContain('Rita Revisora Sigilosa')
    expect(JSON.stringify(visao)).not.toContain(c.r1.email)
  })

  it('a publicação continua no ar com o nome do autor; a autoria se desliga da conta e o arquivo exportado sai', async () => {
    const p = await pub.publicada()
    await exportacaoPronta(p.autor)
    const nome = await arquivoDe(p.autor.id)
    expect((await excluir(p.autor)).statusCode).toBe(204)
    const publica = await pub.lerPublica(p.sufixo)
    expect(publica.autores[0]?.nome).toBe('Ana Autora Fictícia')
    expect(await dono.selectFrom('autores_manuscrito').select('id').where('usuario_id', '=', p.autor.id).execute()).toEqual([])
    expect(await existe(nome)).toBe(false)
  })

  it('editor com manuscritos em andamento: o admin é avisado para escolher quem assume', async () => {
    const c = await rev.cenario()
    expect((await excluir(c.editor)).statusCode).toBe(204)
    expect((await avisosDe(admin.id)).at(-1)).toMatchObject({ tipo: 'editor_saiu', link: `/r/${c.revista.sigla}` })
  })
})
