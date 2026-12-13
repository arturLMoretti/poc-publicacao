// Telas de correção e retratação (RF-023; FL-010): os links na página do manuscrito por papel, a correção partindo
// da versão atual com a nota e a retratação com confirmação.
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NAO_PUBLICADO } from '@/publicacao/comum'
import { CORRECAO_PUBLICADA, RETIRADA_NAO_MUDA } from '@/publicacao/Corrigir'
import { RETRATADA } from '@/publicacao/Retratar'
import { clicar, emRota, erro, logado, membro, preencher, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000d1'
const SUFIXO = '2026.00042'
const dia = '2026-12-13T15:00:00.000Z'
const revista = { sigla: 'RQ', nome: revistaRq.nome }
const comoMembro = { 'GET /api/eu': logado(membro) }
const autores = [
  { nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: null, correspondente: true },
  { nome: 'Beto Coautor Fictício', afiliacao: 'Instituto Fictício', orcid: null, correspondente: false },
]

const manuscrito = (meuPapel: string, registro: string | null = SUFIXO) => ({
  id: ID, titulo: 'Adsorção fictícia em zeólita', revista, etapa: 'publicado', etapaDesde: dia, prazoEm: null, versaoAtual: 1, atualizadoEm: dia,
  meuPapel, rascunho: null, cienciaDadosPublicosEm: dia, versoes: [{ numero: 1, criadaEm: dia }], eventos: [], registro,
})

const publicacao = (mudar: object = {}) => ({
  registro: `REQ/${SUFIXO}`, sufixo: SUFIXO, titulo: 'Adsorção fictícia em zeólita', autores, revista, resumoSimples: 'Explicação simples fictícia.', publicadaEm: dia,
  situacao: 'normal', versao: 1, versaoAtual: 1, retratacao: null, retirada: null, resumo: 'Resumo fictício.', palavrasChave: ['adsorção', 'zeólita', 'PSA'],
  licenca: 'CC-BY-4.0', doi: null, secoes: [{ chave: 'introducao', titulo: 'Introdução', texto: 'Texto fictício de Introdução.' }],
  versoes: [{ numero: 1, publicadaEm: dia, nota: null }], endereco: `https://app.teste/REQ/${SUFIXO}`, ...mudar,
})

const rotaManuscrito = (papel: string, registro: string | null = SUFIXO) => ({ [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito(papel, registro) } })

afterEach(() => vi.unstubAllGlobals())

describe('links na página do manuscrito publicado', () => {
  it('o editor vê corrigir, retratar e o pedido de retirada', async () => {
    simularApi({ ...comoMembro, ...rotaManuscrito('editor'), [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Corrigir a publicação' })).toHaveAttribute('href', `/m/${ID}/corrigir`)
    expect(screen.getByRole('link', { name: 'Retratar' })).toHaveAttribute('href', `/m/${ID}/retratar`)
  })

  it('o autor não vê corrigir nem retratar', async () => {
    simularApi({ ...comoMembro, ...rotaManuscrito('autor') })
    emRota(`/m/${ID}`)
    await screen.findByText(/Registro REQ\/2026\.00042/)
    expect(screen.queryByRole('link', { name: 'Corrigir a publicação' })).not.toBeInTheDocument()
  })
})

describe('corrigir (RF-023)', () => {
  const rotas = (extra: object = {}) => ({ ...comoMembro, ...rotaManuscrito('editor'), [`GET /api/publicacoes/${SUFIXO}`]: { corpo: publicacao() }, ...extra })

  it('parte da versão atual, manda o conteúdo com a nota e volta ao manuscrito com o aviso', async () => {
    const pedidos = simularApi(rotas({ [`POST /api/publicacoes/${SUFIXO}/correcao`]: { status: 201, corpo: publicacao({ versao: 2, versaoAtual: 2 }) } }))
    emRota(`/m/${ID}/corrigir`)
    expect(await screen.findByLabelText('Título')).toHaveValue('Adsorção fictícia em zeólita')
    expect(screen.getByLabelText('Introdução')).toHaveValue('Texto fictício de Introdução.')
    expect(screen.getByText(/A versão 2 entra no lugar da 1/)).toBeInTheDocument()
    preencher('Afiliação do autor 2', 'Instituto Fictício Corrigido')
    preencher('Nota da correção', 'Afiliação do segundo autor corrigida.')
    clicar('Publicar a correção')
    expect(await screen.findByText(CORRECAO_PUBLICADA)).toBeInTheDocument()
    const enviado = pedidos.find((p) => p.metodo === 'POST')?.corpo as { nota: string; palavrasChave: string[]; autores: { afiliacao: string }[]; secoes: { chave: string; texto: string }[] }
    expect(enviado.nota).toBe('Afiliação do segundo autor corrigida.')
    expect(enviado.palavrasChave).toEqual(['adsorção', 'zeólita', 'PSA'])
    expect(enviado.autores[1]?.afiliacao).toBe('Instituto Fictício Corrigido')
    expect(enviado.secoes.find((s) => s.chave === 'introducao')).toEqual({ chave: 'introducao', texto: 'Texto fictício de Introdução.' })
  })

  it('mostra o erro da API e não sai da tela', async () => {
    const campos = [{ campo: 'nota', mensagem: 'Escreva o que mudou nesta correção. A nota fica visível na página.' }]
    simularApi(rotas({ [`POST /api/publicacoes/${SUFIXO}/correcao`]: { status: 400, corpo: erro('entrada_invalida', 'Confira os campos.', campos) } }))
    emRota(`/m/${ID}/corrigir`)
    await screen.findByLabelText('Título')
    clicar('Publicar a correção')
    expect(await screen.findByText('Escreva o que mudou nesta correção. A nota fica visível na página.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publicar a correção' })).toBeEnabled()
  })

  it('publicação retirada não abre a correção; manuscrito sem registro também não', async () => {
    simularApi(rotas({ [`GET /api/publicacoes/${SUFIXO}`]: { corpo: publicacao({ situacao: 'retirada', secoes: null, retirada: { em: dia, motivo: 'Pedido fictício' } }) } }))
    const { unmount } = emRota(`/m/${ID}/corrigir`)
    expect(await screen.findByText(RETIRADA_NAO_MUDA)).toBeInTheDocument()
    unmount()
    simularApi({ ...comoMembro, ...rotaManuscrito('editor', null) })
    emRota(`/m/${ID}/corrigir`)
    expect(await screen.findByText(NAO_PUBLICADO)).toBeInTheDocument()
  })
})

describe('retratar (RF-023)', () => {
  it('pede confirmação, manda o motivo e volta com o aviso', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      ...rotaManuscrito('editor'),
      [`POST /api/publicacoes/${SUFIXO}/retratacao`]: { corpo: publicacao({ situacao: 'retratada', retratacao: { em: dia, motivo: 'Dados fictícios inconsistentes' } }) },
    })
    emRota(`/m/${ID}/retratar`)
    await screen.findByLabelText('Motivo da retratação')
    preencher('Motivo da retratação', 'Dados fictícios inconsistentes')
    clicar('Retratar')
    expect(screen.getByText("Retratar 'Adsorção fictícia em zeólita'? A página continua no ar com o aviso e o motivo antes do texto.")).toBeInTheDocument()
    clicar('Voltar')
    expect(pedidos.filter((p) => p.metodo === 'POST')).toEqual([])
    clicar('Retratar')
    clicar('Confirmar a retratação')
    expect(await screen.findByText(RETRATADA)).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ motivo: 'Dados fictícios inconsistentes' })
  })

  it('mostra o motivo do conflito quando já foi retratada', async () => {
    simularApi({
      ...comoMembro,
      ...rotaManuscrito('editor'),
      [`POST /api/publicacoes/${SUFIXO}/retratacao`]: { status: 409, corpo: erro('conflito', 'Conflito.', [{ campo: 'publicacao', mensagem: 'Esta publicação já foi retratada.' }]) },
    })
    emRota(`/m/${ID}/retratar`)
    await screen.findByLabelText('Motivo da retratação')
    preencher('Motivo da retratação', 'Outro motivo')
    clicar('Retratar')
    clicar('Confirmar a retratação')
    expect(await screen.findByText('Esta publicação já foi retratada.')).toBeInTheDocument()
  })
})
