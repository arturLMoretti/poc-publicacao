// Meus dados (RF-029 a RF-032; FL-017, FL-018): a tela com as listas, corrigir o perfil, pedir correção da autoria,
// exportar e excluir a conta com a oferta de retirada.
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  EXPLICACAO_EXCLUSAO,
  MENSAGEM_EXPORTACAO_EM_PREPARO,
  MENSAGEM_EXPORTACAO_FALHOU,
  MENSAGEM_EXPORTACAO_PEDIDA,
  MENSAGEM_FALHA_EXCLUSAO,
  MENSAGEM_SEM_AUTORIAS,
  mensagemTemPublicacoes,
  type Exportacao,
  type MeusDados,
} from '@poc/compartilhado/meus-dados.ts'
import { clicar, emRota, erro, logado, membro, preencher, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000d1'
const dia = '2026-12-13T15:00:00.000Z'
const revista = { sigla: 'RQ', nome: 'Revista de Química Fictícia' }

const vazio: MeusDados = {
  perfil: { nome: membro.nome, email: membro.email, afiliacao: null, orcid: null, papel: 'membro', criadaEm: dia },
  editorDe: [],
  autorias: [],
  revisoes: [],
  declaracoes: [],
}
const publicada = { manuscritoId: ID, titulo: 'Adsorção fictícia em zeólita', revista, etapa: 'publicado' as const, registro: '2026.00042', situacaoPublicacao: 'normal' as const, comoAutor: { nome: membro.nome, afiliacao: 'Universidade Fictícia', orcid: null } }
const cheio: MeusDados = {
  ...vazio,
  editorDe: [revista],
  autorias: [publicada],
  revisoes: [{ titulo: 'Outro trabalho fictício', revista, rodada: 1, situacao: 'aceito', parecerEntregueEm: dia, recomendacao: 'revisao_maior' }],
  declaracoes: [{ titulo: 'Outro trabalho fictício', revista, temConflito: false, descricao: null, declaradaEm: dia }],
}
const semExportacao: Exportacao = { situacao: null, pedidaEm: null, prontaEm: null, expiraEm: null }

const rotas = (d: MeusDados, e: Exportacao = semExportacao) => ({ 'GET /api/eu': logado(membro), 'GET /api/eu/dados': { corpo: d }, 'GET /api/eu/exportacao': { corpo: e } })

afterEach(() => vi.unstubAllGlobals())

describe('Meus dados', () => {
  it('mostra autorias, revisões, declarações e as revistas que edito', async () => {
    simularApi(rotas(cheio))
    emRota('/meus-dados')
    expect(await screen.findByRole('heading', { name: 'Meus dados' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Autorias (1)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Adsorção fictícia em zeólita' })).toHaveAttribute('href', `/m/${ID}`)
    expect(screen.getByText(/REQ\/2026\.00042/)).toBeInTheDocument()
    expect(screen.getByText(/rodada 1 · aceito · parecer entregue em/)).toBeInTheDocument()
    expect(screen.getByText(/sem conflito/)).toBeInTheDocument()
    expect(screen.getByText('RQ · Revista de Química Fictícia')).toBeInTheDocument()
  })

  it('sem autorias nem revisões mostra o estado vazio', async () => {
    simularApi(rotas(vazio))
    emRota('/meus-dados')
    expect(await screen.findByText(MENSAGEM_SEM_AUTORIAS)).toBeInTheDocument()
  })

  it('corrige o perfil', async () => {
    const pedidos = simularApi({ ...rotas(vazio), 'PATCH /api/eu': { status: 204 } })
    emRota('/meus-dados')
    await screen.findByRole('heading', { name: 'Perfil' })
    preencher('Afiliação', 'Instituto Novo Fictício')
    clicar('Salvar')
    expect(await screen.findByText('Dados corrigidos.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'PATCH')?.corpo).toEqual({ nome: membro.nome, afiliacao: 'Instituto Novo Fictício', orcid: '' })
  })

  it('pede ao editor a correção da autoria numa publicação', async () => {
    const pedidos = simularApi({ ...rotas(cheio), 'POST /api/eu/correcao-autoria': { corpo: { mensagem: 'Pedido de correção enviado ao editor.' } } })
    emRota('/meus-dados')
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir correção da autoria' }))
    preencher('O que precisa mudar na autoria', 'Faltou o segundo sobrenome fictício.')
    clicar('Enviar ao editor')
    expect(await screen.findByText('Pedido de correção enviado ao editor.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/api/eu/correcao-autoria')?.corpo).toEqual({ registro: '2026.00042', descricao: 'Faltou o segundo sobrenome fictício.' })
  })

  it('mostra o erro do pedido de correção', async () => {
    simularApi({ ...rotas(cheio), 'POST /api/eu/correcao-autoria': { status: 400, corpo: erro('entrada_invalida', 'Confira.', [{ campo: 'descricao', mensagem: 'Diga o que precisa mudar na autoria.' }]) } })
    emRota('/meus-dados')
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir correção da autoria' }))
    clicar('Enviar ao editor')
    expect(await screen.findByText('Diga o que precisa mudar na autoria.')).toBeInTheDocument()
  })
})

describe('exportar meus dados', () => {
  it('pede a exportação e mostra que está em preparo', async () => {
    let pedida = false
    simularApi({
      ...rotas(vazio),
      'GET /api/eu/exportacao': () => ({ corpo: pedida ? { ...semExportacao, situacao: 'pedida', pedidaEm: dia } : semExportacao }),
      'POST /api/eu/exportacao': () => {
        pedida = true
        return { corpo: { mensagem: MENSAGEM_EXPORTACAO_PEDIDA } }
      },
    })
    emRota('/meus-dados')
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir exportação' }))
    expect(await screen.findByText(MENSAGEM_EXPORTACAO_PEDIDA)).toBeInTheDocument()
  })

  it('mostra o pedido em preparo', async () => {
    simularApi(rotas(vazio, { ...semExportacao, situacao: 'pedida', pedidaEm: dia }))
    emRota('/meus-dados')
    expect(await screen.findByText(MENSAGEM_EXPORTACAO_EM_PREPARO)).toBeInTheDocument()
  })

  it('mostra a falha e o erro de pedir duas vezes', async () => {
    simularApi({ ...rotas(vazio, { ...semExportacao, situacao: 'falhou', pedidaEm: dia }), 'POST /api/eu/exportacao': { status: 409, corpo: erro('conflito', 'Conflito.', [{ campo: 'exportacao', mensagem: MENSAGEM_EXPORTACAO_EM_PREPARO }]) } })
    emRota('/meus-dados')
    expect(await screen.findByText(MENSAGEM_EXPORTACAO_FALHOU)).toBeInTheDocument()
    clicar('Pedir de novo')
    expect(await screen.findByText(MENSAGEM_EXPORTACAO_EM_PREPARO)).toBeInTheDocument()
  })

  it('baixa o arquivo pronto com a senha; senha errada mostra o erro', async () => {
    const pronta: Exportacao = { situacao: 'pronta', pedidaEm: dia, prontaEm: dia, expiraEm: '2026-12-20T15:00:00.000Z' }
    let senhaCerta = false
    const pedidos = simularApi({
      ...rotas(vazio, pronta),
      'POST /api/eu/exportacao/arquivo': (corpo) => {
        senhaCerta = (corpo as { senha: string }).senha === 'senha certa de teste'
        return senhaCerta ? { corpo: { perfil: {} } } : { status: 400, corpo: erro('senha_incorreta', 'Senha incorreta.', [{ campo: 'senha', mensagem: 'Senha incorreta.' }]) }
      },
    })
    const criarUrl = vi.fn(() => 'blob:teste')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: vi.fn() }))
    emRota('/meus-dados')
    await screen.findByLabelText('Sua senha')
    preencher('Sua senha', 'senha errada')
    clicar('Baixar arquivo')
    expect(await screen.findByText('Senha incorreta.')).toBeInTheDocument()
    preencher('Sua senha', 'senha certa de teste')
    clicar('Baixar arquivo')
    await waitFor(() => expect(criarUrl).toHaveBeenCalled())
    expect(pedidos.filter((p) => p.caminho === '/api/eu/exportacao/arquivo')).toHaveLength(2)
  })
})

describe('excluir minha conta', () => {
  it('explica, oferece a retirada das publicações e exclui com senha e confirmação', async () => {
    const pedidos = simularApi({ ...rotas(cheio), 'DELETE /api/eu': { status: 204 } })
    emRota('/meus-dados/excluir')
    expect(await screen.findByText(EXPLICACAO_EXCLUSAO)).toBeInTheDocument()
    expect(screen.getByText(mensagemTemPublicacoes(1))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir retirada' })).toHaveAttribute('href', `/m/${ID}/retirada`)
    const botao = screen.getByRole('button', { name: 'Excluir minha conta' })
    expect(botao).toBeDisabled()
    preencher('Sua senha', 'senha de teste')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(botao)
    await waitFor(() => expect(pedidos.find((p) => p.metodo === 'DELETE')?.corpo).toEqual({ senha: 'senha de teste', confirmo: true }))
  })

  it('senha errada mostra o erro, e sem publicações não há oferta de retirada', async () => {
    simularApi({ ...rotas(vazio), 'DELETE /api/eu': { status: 400, corpo: erro('senha_incorreta', 'Senha incorreta.', [{ campo: 'senha', mensagem: 'Senha incorreta.' }]) } })
    emRota('/meus-dados/excluir')
    expect(await screen.findByText(EXPLICACAO_EXCLUSAO)).toBeInTheDocument()
    expect(screen.queryByText(/Pedir retirada/)).not.toBeInTheDocument()
    preencher('Sua senha', 'senha errada')
    fireEvent.click(screen.getByRole('checkbox'))
    clicar('Excluir minha conta')
    expect(await screen.findByText('Senha incorreta.')).toBeInTheDocument()
  })

  it('falha inesperada diz que nada foi apagado', async () => {
    simularApi({ ...rotas(vazio), 'DELETE /api/eu': { status: 500, corpo: erro('erro_interno', 'Erro.') } })
    emRota('/meus-dados/excluir')
    await screen.findByText(EXPLICACAO_EXCLUSAO)
    preencher('Sua senha', 'senha de teste')
    fireEvent.click(screen.getByRole('checkbox'))
    clicar('Excluir minha conta')
    expect(await screen.findByText(MENSAGEM_FALHA_EXCLUSAO)).toBeInTheDocument()
  })

  it('Minha conta leva a Meus dados', async () => {
    simularApi(rotas(vazio))
    emRota('/conta')
    expect(await screen.findByRole('link', { name: 'Meus dados' })).toHaveAttribute('href', '/meus-dados')
  })
})
