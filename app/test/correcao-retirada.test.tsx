// Telas de correção, retratação e retirada (RF-023, RF-033; FL-005, FL-010): os links na página do manuscrito por
// papel, a correção partindo da versão atual com a nota, a retratação com confirmação e os passos da retirada.
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CONFIRME_AVISO, EXPLICACAO_RETIRADA } from '@poc/compartilhado/retirada.ts'
import { NAO_PUBLICADO } from '@/publicacao/comum'
import { CORRECAO_PUBLICADA, RETIRADA_NAO_MUDA } from '@/publicacao/Corrigir'
import { RETRATADA } from '@/publicacao/Retratar'
import { clicar, emRota, erro, logado, membro, preencher, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000d1'
const PEDIDO = '00000000-0000-4000-8000-0000000000d2'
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

const pedido = (mudar: object = {}) => ({
  id: PEDIDO, situacao: 'aberto', quemPediu: 'Ana Autora Fictícia', pedidoEm: dia, motivo: 'Erro fictício nos dados.', avisouCoautoresSemConta: true,
  prazoManifestacao: '2026-12-28T15:00:00.000Z', prazoDecisao: '2027-01-12T15:00:00.000Z', decididoEm: null, motivoDecisao: null, ...mudar,
})

const estado = (mudar: object = {}) => ({
  papel: 'autor', sufixo: SUFIXO, titulo: 'Adsorção fictícia em zeólita', situacaoPublicacao: 'normal', coautoresMembros: 1, coautoresSemConta: 1,
  pedido: null, souQuemPediu: false, possoManifestar: false, minhaManifestacao: null, manifestacoes: null, ...mudar,
})

const rotaManuscrito = (papel: string, registro: string | null = SUFIXO) => ({ [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito(papel, registro) } })

afterEach(() => vi.unstubAllGlobals())

describe('links na página do manuscrito publicado', () => {
  it('o editor vê corrigir, retratar e o pedido de retirada', async () => {
    simularApi({ ...comoMembro, ...rotaManuscrito('editor'), [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Corrigir a publicação' })).toHaveAttribute('href', `/m/${ID}/corrigir`)
    expect(screen.getByRole('link', { name: 'Retratar' })).toHaveAttribute('href', `/m/${ID}/retratar`)
    expect(screen.getByRole('link', { name: 'Pedido de retirada' })).toHaveAttribute('href', `/m/${ID}/retirada`)
  })

  it('o autor vê só a retirada; o revisor não vê nada disso', async () => {
    simularApi({ ...comoMembro, ...rotaManuscrito('autor') })
    const { unmount } = emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Retirada' })).toHaveAttribute('href', `/m/${ID}/retirada`)
    expect(screen.queryByRole('link', { name: 'Corrigir a publicação' })).not.toBeInTheDocument()
    unmount()
    simularApi({ ...comoMembro, ...rotaManuscrito('revisor') })
    emRota(`/m/${ID}`)
    await screen.findByText(/Registro REQ\/2026\.00042/)
    expect(screen.queryByRole('link', { name: 'Retirada' })).not.toBeInTheDocument()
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

describe('retirada (RF-033)', () => {
  const caminho = `GET /api/publicacoes/${SUFIXO}/retirada`

  it('o autor pede com motivo e confirma o aviso aos coautores sem conta', async () => {
    let estadoAtual = estado()
    const pedidos = simularApi({
      ...comoMembro,
      ...rotaManuscrito('autor'),
      [caminho]: () => ({ corpo: estadoAtual }),
      [`POST /api/publicacoes/${SUFIXO}/retirada`]: (corpo) => {
        if (!(corpo as { avisouCoautoresSemConta: boolean }).avisouCoautoresSemConta) return { status: 400, corpo: erro('entrada_invalida', 'Confira.', [{ campo: 'avisouCoautoresSemConta', mensagem: CONFIRME_AVISO }]) }
        estadoAtual = estado({ pedido: pedido(), souQuemPediu: true })
        return { status: 201 }
      },
    })
    emRota(`/m/${ID}/retirada`)
    expect(await screen.findByText(EXPLICACAO_RETIRADA)).toBeInTheDocument()
    expect(screen.getByText('1 coautor(es) com conta serão avisados e poderão se manifestar.')).toBeInTheDocument()
    preencher('Motivo do pedido', 'Erro fictício nos dados.')
    clicar('Pedir a retirada')
    expect(await screen.findByText(CONFIRME_AVISO)).toBeInTheDocument()
    screen.getByLabelText('Avisei os 1 coautor(es) que não têm conta na plataforma.').click()
    clicar('Pedir a retirada')
    expect(await screen.findByText('Aguardando a manifestação dos coautores')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pedir a retirada' })).not.toBeInTheDocument()
    expect(pedidos.filter((p) => p.metodo === 'POST').at(-1)?.corpo).toEqual({ motivo: 'Erro fictício nos dados.', avisouCoautoresSemConta: true })
  })

  it('o coautor se manifesta uma vez e depois vê a própria manifestação', async () => {
    let estadoAtual = estado({ pedido: pedido(), possoManifestar: true, coautoresSemConta: 0 })
    simularApi({
      ...comoMembro,
      ...rotaManuscrito('autor'),
      [caminho]: () => ({ corpo: estadoAtual }),
      [`POST /api/retiradas/${PEDIDO}/manifestacao`]: () => {
        estadoAtual = estado({ pedido: pedido(), minhaManifestacao: 'Concordo.', coautoresSemConta: 0 })
        return { status: 201 }
      },
    })
    emRota(`/m/${ID}/retirada`)
    expect(await screen.findByText(/Só o editor lê/)).toBeInTheDocument()
    preencher('Manifestação', 'Concordo.')
    clicar('Enviar a manifestação')
    expect(await screen.findByText('Sua manifestação: Concordo.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar a manifestação' })).not.toBeInTheDocument()
  })

  it('o editor lê as manifestações e espera os coautores enquanto o pedido está aberto', async () => {
    simularApi({
      ...comoMembro,
      ...rotaManuscrito('editor'),
      [caminho]: { corpo: estado({ papel: 'editor', pedido: pedido(), manifestacoes: [{ nome: 'Beto Coautor Fictício', texto: 'Prefiro corrigir.', em: dia }] }) },
    })
    emRota(`/m/${ID}/retirada`)
    expect(await screen.findByText('Prefiro corrigir.')).toBeInTheDocument()
    expect(screen.getByText('Os coautores podem se manifestar até 28/12/2026.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aceitar a retirada' })).not.toBeInTheDocument()
  })

  it('o editor recusa com motivo', async () => {
    let estadoAtual = estado({ papel: 'editor', pedido: pedido({ situacao: 'pronto_para_decisao' }), manifestacoes: [] })
    const pedidos = simularApi({
      ...comoMembro,
      ...rotaManuscrito('editor'),
      [caminho]: () => ({ corpo: estadoAtual }),
      [`POST /api/retiradas/${PEDIDO}/decisao`]: (corpo) => {
        const recusar = (corpo as { decisao: string }).decisao === 'recusar'
        estadoAtual = estado({ papel: 'editor', manifestacoes: [], pedido: pedido(recusar ? { situacao: 'recusado', motivoDecisao: 'Cabe numa correção.' } : { situacao: 'aceito' }) })
        return { corpo: null }
      },
    })
    emRota(`/m/${ID}/retirada`)
    expect(await screen.findByText('Nenhuma manifestação.')).toBeInTheDocument()
    preencher('Motivo da recusa', 'Cabe numa correção.')
    clicar('Recusar o pedido')
    expect(await screen.findByText('Recusado')).toBeInTheDocument()
    expect(screen.getByText('Cabe numa correção.')).toBeInTheDocument()
    expect(pedidos.filter((p) => p.metodo === 'POST').at(-1)?.corpo).toEqual({ decisao: 'recusar', motivo: 'Cabe numa correção.' })

  })

  it('aceitar pede confirmação e mostra o link para a página com o aviso', async () => {
    let estadoAtual = estado({ papel: 'editor', pedido: pedido({ situacao: 'pronto_para_decisao' }), manifestacoes: [] })
    const pedidos = simularApi({
      ...comoMembro,
      ...rotaManuscrito('editor'),
      [caminho]: () => ({ corpo: estadoAtual }),
      [`POST /api/retiradas/${PEDIDO}/decisao`]: () => {
        estadoAtual = estado({ papel: 'editor', situacaoPublicacao: 'retirada', manifestacoes: [], pedido: pedido({ situacao: 'aceito', decididoEm: dia }) })
        return { corpo: null }
      },
    })
    emRota(`/m/${ID}/retirada`)
    await screen.findByRole('button', { name: 'Aceitar a retirada' })
    clicar('Aceitar a retirada')
    expect(screen.getByText(/O texto completo sai do ar de vez/)).toBeInTheDocument()
    clicar('Confirmar a retirada')
    expect(await screen.findByRole('link', { name: 'Ver a página do registro com o aviso' })).toHaveAttribute('href', `/REQ/${SUFIXO}`)
    expect(pedidos.filter((p) => p.metodo === 'POST').at(-1)?.corpo).toEqual({ decisao: 'aceitar' })
  })

  it('sem pedido, o editor vê que não há o que decidir; publicação retirada não deixa pedir de novo', async () => {
    simularApi({ ...comoMembro, ...rotaManuscrito('editor'), [caminho]: { corpo: estado({ papel: 'editor', manifestacoes: [] }) } })
    const { unmount } = emRota(`/m/${ID}/retirada`)
    expect(await screen.findByText('Nenhum pedido de retirada para esta publicação.')).toBeInTheDocument()
    unmount()
    simularApi({ ...comoMembro, ...rotaManuscrito('autor'), [caminho]: { corpo: estado({ situacaoPublicacao: 'retirada', pedido: pedido({ situacao: 'aceito', decididoEm: dia }) }) } })
    emRota(`/m/${ID}/retirada`)
    expect(await screen.findByText('Aceito: o texto completo saiu do ar e o registro continua')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pedir a retirada' })).not.toBeInTheDocument())
  })
})
