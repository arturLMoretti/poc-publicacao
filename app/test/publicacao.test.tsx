// Telas da publicação (RF-018, RF-019, RF-020, RF-022, RF-028; FL-009): lista do início, publicar com conferência
// e confirmação, registro na página do manuscrito, exportar metadados no painel e link da página pública da revista.
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FALHOU } from '@/publicacao/Publicar'
import { clicar, emRota, erro, logado, membro, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000c1'
const comoMembro = { 'GET /api/eu': logado(membro) }
const revista = { sigla: 'RQ', nome: revistaRq.nome }
const dia = '2026-12-13T15:00:00.000Z'
const autores = [
  { nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '0000-0002-1825-0097', correspondente: true },
  { nome: 'Beto Coautor Fictício', afiliacao: 'Instituto Fictício', orcid: null, correspondente: false },
]

const resumoPublicacao = (n: number) => ({
  registro: `REQ/2026.${String(n).padStart(5, '0')}`,
  sufixo: `2026.${String(n).padStart(5, '0')}`,
  titulo: `Artigo fictício ${n}`,
  autores,
  revista,
  resumoSimples: n === 1 ? 'Explicação fictícia simples.' : null,
  publicadaEm: dia,
  situacao: 'normal',
})

const manuscrito = (etapa: string, registro: string | null = null) => ({
  id: ID, titulo: 'Adsorção fictícia em zeólita', revista, etapa, etapaDesde: dia, prazoEm: null, versaoAtual: 2, atualizadoEm: dia,
  meuPapel: 'editor', rascunho: null, cienciaDadosPublicosEm: dia, versoes: [{ numero: 1, criadaEm: dia }, { numero: 2, criadaEm: dia }], eventos: [], registro,
})

const versao = (mudar: object = {}) => ({
  numero: 2, titulo: 'Adsorção fictícia em zeólita', resumo: 'Resumo fictício.', palavrasChave: ['adsorção'], licenca: 'CC-BY-4.0',
  declaracaoConflito: null, resumoSimples: null, secoes: [], autores, resumoMudancas: 'Mudanças fictícias.', hashSha256: 'a'.repeat(64), criadaEm: dia, ...mudar,
})

const publicada = { ...resumoPublicacao(42), titulo: 'Adsorção fictícia em zeólita', versao: 1, versaoAtual: 1, retratacao: null, retirada: null, resumo: 'Resumo fictício.', palavrasChave: [], licenca: 'CC-BY-4.0', doi: null, secoes: [], versoes: [{ numero: 1, publicadaEm: dia, nota: null }], endereco: 'https://app.teste/REQ/2026.00042' }

afterEach(() => vi.unstubAllGlobals())

describe('início: lista das publicações (RF-018)', () => {
  it('mostra título, autores, revista e registro, com link para a página pública', async () => {
    simularApi({ ...comoMembro, 'GET /api/publicacoes?pagina=1': { corpo: { itens: [resumoPublicacao(1)], proxima: null } } })
    emRota('/')
    const link = await screen.findByRole('link', { name: 'Artigo fictício 1' })
    expect(link).toHaveAttribute('href', '/REQ/2026.00001')
    expect(screen.getByText('Ana Autora Fictícia; Beto Coautor Fictício')).toBeInTheDocument()
    expect(screen.getByText('Explicação fictícia simples.')).toBeInTheDocument()
    expect(screen.getByText(`${revistaRq.nome} · REQ/2026.00001 · 13 de dezembro de 2026`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
  })

  it('"Carregar mais" traz a página seguinte embaixo da primeira', async () => {
    simularApi({
      ...comoMembro,
      'GET /api/publicacoes?pagina=1': { corpo: { itens: [resumoPublicacao(2)], proxima: 2 } },
      'GET /api/publicacoes?pagina=2': { corpo: { itens: [resumoPublicacao(1)], proxima: null } },
    })
    emRota('/')
    await screen.findByRole('link', { name: 'Artigo fictício 2' })
    clicar('Carregar mais')
    expect(await screen.findByRole('link', { name: 'Artigo fictício 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Artigo fictício 2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
  })

  it('sem publicações mostra o estado vazio; com erro mostra a mensagem', async () => {
    simularApi({ ...comoMembro, 'GET /api/publicacoes?pagina=1': { corpo: { itens: [], proxima: null } } })
    const { unmount } = emRota('/')
    expect(await screen.findByText('Ainda não há publicações')).toBeInTheDocument()
    unmount()
    simularApi({ ...comoMembro, 'GET /api/publicacoes?pagina=1': { status: 500, corpo: erro('erro_interno', 'Algo deu errado do nosso lado. Tente de novo.') } })
    emRota('/')
    expect(await screen.findByText('Algo deu errado do nosso lado. Tente de novo.')).toBeInTheDocument()
  })
})

describe('publicar (RF-018, RF-019; FL-009)', () => {
  const rotas = (extra: object = {}) => ({
    ...comoMembro,
    [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('aceito') },
    [`GET /api/manuscritos/${ID}/versoes/2`]: { corpo: versao() },
    ...extra,
  })

  it('o editor vê o botão Publicar no manuscrito aceito', async () => {
    simularApi({ ...rotas(), [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Publicar' })).toHaveAttribute('href', `/m/${ID}/publicar`)
  })

  it('mostra a conferência da versão aceita, avisa do ORCID e publica depois de confirmar', async () => {
    const pedidos = simularApi(rotas({ [`POST /api/manuscritos/${ID}/publicar`]: { status: 201, corpo: publicada } }))
    emRota(`/m/${ID}/publicar`)
    expect(await screen.findByText('Confira os dados da versão aceita (V2). Eles vão para a página do registro e para o depósito de DOI.')).toBeInTheDocument()
    expect(screen.getByText('Beto Coautor Fictício · Instituto Fictício · sem ORCID')).toBeInTheDocument()
    expect(screen.getByText('1 autor sem ORCID. Dá para publicar; o ORCID ajuda no depósito de DOI depois.')).toBeInTheDocument()
    clicar('Publicar')
    expect(screen.getByText("Publicar 'Adsorção fictícia em zeólita'? O registro emitido é permanente: não pode ser apagado nem trocado de publicação.")).toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false)
    clicar('Confirmar e publicar')
    expect(await screen.findByText('Publicado. Registro: REQ/2026.00042.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir a página pública do registro' })).toHaveAttribute('href', '/REQ/2026.00042')
  })

  it('Voltar fecha a confirmação sem publicar', async () => {
    const pedidos = simularApi(rotas())
    emRota(`/m/${ID}/publicar`)
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }))
    clicar('Voltar')
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false)
  })

  it('com campo faltando, diz o que falta e não deixa publicar', async () => {
    simularApi(rotas({ [`GET /api/manuscritos/${ID}/versoes/2`]: { corpo: versao({ resumo: null, autores: [{ ...autores[1], afiliacao: null }] }) } }))
    emRota(`/m/${ID}/publicar`)
    expect(await screen.findByText('Para publicar, falta: resumo, afiliação de Beto Coautor Fictício.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument()
  })

  it('se a publicação falha, diz que nenhum registro foi emitido', async () => {
    simularApi(rotas({ [`POST /api/manuscritos/${ID}/publicar`]: { status: 500, corpo: erro('erro_interno', 'Algo deu errado do nosso lado. Tente de novo.') } }))
    emRota(`/m/${ID}/publicar`)
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }))
    clicar('Confirmar e publicar')
    expect(await screen.findByText(FALHOU)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar e publicar' })).toBeEnabled()
  })

  it('quando outro editor já publicou, mostra o motivo do conflito', async () => {
    simularApi(rotas({ [`POST /api/manuscritos/${ID}/publicar`]: { status: 409, corpo: erro('conflito', 'Só um manuscrito aceito pode ser publicado.') } }))
    emRota(`/m/${ID}/publicar`)
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }))
    clicar('Confirmar e publicar')
    expect(await screen.findByText('Só um manuscrito aceito pode ser publicado.')).toBeInTheDocument()
  })

  it('manuscrito que não está aceito não abre a conferência', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('em_revisao') } })
    emRota(`/m/${ID}/publicar`)
    expect(await screen.findByText('Só um manuscrito aceito pode ser publicado.')).toBeInTheDocument()
  })
})

describe('registro na página do manuscrito (RF-020)', () => {
  it('depois de publicado, mostra o registro e o link da página pública', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: { ...manuscrito('publicado', '2026.00042'), meuPapel: 'autor' } } })
    emRota(`/m/${ID}`)
    expect(await screen.findByText(/Registro REQ\/2026\.00042/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'página pública' })).toHaveAttribute('href', '/REQ/2026.00042')
  })
})

describe('exportar metadados no painel (RF-022)', () => {
  const painel = { 'GET /api/revistas/RQ/painel': { corpo: { revista: { ...revista, prazos: revistaRq.prazos }, manuscritos: [] } } }
  const linha = {
    registro: 'REQ/2026.00042', sufixo: '2026.00042', doi: null, titulo: 'Artigo fictício', autores: autores.map(({ correspondente: _c, ...a }) => a),
    dataPublicacao: '2026-12-13', revista: revistaRq.nome, licenca: 'CC-BY-4.0', resumo: 'Resumo fictício.', palavrasChave: [], versao: 1, endereco: 'https://app.teste/REQ/2026.00042',
  }

  it('baixa o JSON com as publicações da revista', async () => {
    const criar = vi.fn(() => 'blob:fictício')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() }))
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    simularApi({ ...comoMembro, ...painel, 'GET /api/revistas/RQ/metadados': { corpo: [linha] } })
    emRota('/r/RQ/painel')
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar metadados' }))
    expect(await screen.findByText('1 publicação exportada.')).toBeInTheDocument()
    expect(criar).toHaveBeenCalledTimes(1)
    expect(clique).toHaveBeenCalledTimes(1)
    clique.mockRestore()
  })

  it('sem publicações, avisa que não há o que exportar', async () => {
    simularApi({ ...comoMembro, ...painel, 'GET /api/revistas/RQ/metadados': { corpo: [] } })
    emRota('/r/RQ/painel')
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar metadados' }))
    expect(await screen.findByText('Ainda não há publicações para exportar.')).toBeInTheDocument()
  })

  it('se a exportação falha, mostra a mensagem', async () => {
    simularApi({ ...comoMembro, ...painel, 'GET /api/revistas/RQ/metadados': { status: 403, corpo: erro('segundo_fator_obrigatorio', 'Ligue o segundo fator para continuar.') } })
    emRota('/r/RQ/painel')
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar metadados' }))
    await waitFor(() => expect(screen.getByText('Ligue o segundo fator para continuar.')).toBeInTheDocument())
  })
})

describe('página da revista no app (RF-028)', () => {
  it('tem o link para a página pública da revista', async () => {
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ': { corpo: revistaRq } })
    emRota('/r/RQ')
    expect(await screen.findByRole('link', { name: 'Página pública da revista, aberta a qualquer pessoa' })).toHaveAttribute('href', '/revista/RQ')
  })
})
