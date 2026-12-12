// Submeter e acompanhar o manuscrito (RF-001, RF-002, RF-003, RF-005, RF-006; FL-001, FL-002).
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { diasDeAtraso, linhaDaEtapa } from '@/manuscritos/textos'
import { clicar, emRota, erro, logado, membro, preencher, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000b1'
const resumoBase = {
  id: ID,
  titulo: 'Adsorção fictícia em zeólita',
  revista: { sigla: 'RQ', nome: revistaRq.nome },
  etapa: 'rascunho',
  etapaDesde: '2026-12-02T15:00:00.000Z',
  prazoEm: null,
  versaoAtual: 0,
  atualizadoEm: '2026-12-02T15:00:00.000Z',
}
const rascunho = {
  titulo: 'Adsorção fictícia em zeólita',
  resumo: null,
  palavrasChave: [],
  licenca: 'CC-BY-4.0',
  declaracaoConflito: null,
  resumoSimples: null,
  secoes: MODELO_SECOES.map((s) => ({ ...s, texto: '' })),
  autores: [{ nome: membro.nome, afiliacao: null, orcid: null, eu: true }],
}
const emRascunho = { ...resumoBase, meuPapel: 'autor', rascunho, cienciaDadosPublicosEm: null, versoes: [], eventos: [] }
const enviado = {
  ...emRascunho,
  etapa: 'submetido',
  prazoEm: '2026-12-09T15:00:00.000Z',
  versaoAtual: 1,
  cienciaDadosPublicosEm: '2026-12-02T15:00:00.000Z',
  versoes: [{ numero: 1, criadaEm: '2026-12-02T15:00:00.000Z' }],
  eventos: [
    { id: '1', tipo: 'ciencia_dados_publicos', papel: 'autor', numeroRevisor: null, versao: 1, rodada: null, motivo: null, em: '2026-12-02T15:00:00.000Z' },
    { id: '2', tipo: 'submetido', papel: 'autor', numeroRevisor: null, versao: 1, rodada: null, motivo: null, em: '2026-12-02T15:00:00.000Z' },
    { id: '3', tipo: 'convite_aceito', papel: 'revisor', numeroRevisor: 1, versao: null, rodada: 1, motivo: null, em: '2026-12-03T15:00:00.000Z' },
  ],
}
const comoMembro = { 'GET /api/eu': logado(membro) }

describe('meus manuscritos (FL-002)', () => {
  it('sem manuscritos, convida a escolher uma revista', async () => {
    simularApi({ ...comoMembro, 'GET /api/manuscritos': { corpo: [] } })
    emRota('/manuscritos')
    expect(await screen.findByText('Você ainda não submeteu manuscritos. Escolha uma revista para começar.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver revistas' })).toHaveAttribute('href', '/revistas')
  })

  it('lista rascunho e enviado com etapa, desde quando, prazo e atraso', async () => {
    const atrasado = { ...resumoBase, id: '00000000-0000-4000-8000-0000000000b2', titulo: 'Outro fictício', etapa: 'submetido', prazoEm: '2026-12-09T15:00:00.000Z', versaoAtual: 1 }
    simularApi({ ...comoMembro, 'GET /api/manuscritos': { corpo: [resumoBase, atrasado] } })
    emRota('/manuscritos')
    expect(await screen.findByRole('link', { name: resumoBase.titulo })).toHaveAttribute('href', `/r/RQ/submeter/${ID}`)
    expect(screen.getByRole('link', { name: 'Outro fictício' })).toHaveAttribute('href', `/m/${atrasado.id}`)
    expect(screen.getByText('Rascunho desde 02/12/2026 · com você')).toBeInTheDocument()
    expect(screen.getByText('Submetido desde 02/12/2026 · com o editor · prazo 09/12/2026')).toBeInTheDocument()
    expect(screen.getByText(/^Atrasado há \d+ dias$/)).toBeInTheDocument()
  })
})

describe('submeter (FL-001)', () => {
  it('a revista mostra o botão de submeter só quando recebe submissões', async () => {
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ': { corpo: revistaRq } })
    emRota('/r/RQ')
    expect(await screen.findByRole('link', { name: 'Submeter manuscrito' })).toHaveAttribute('href', '/r/RQ/submeter')
  })

  it('revista encerrada não recebe submissão', async () => {
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ': { corpo: { ...revistaRq, situacao: 'encerrada', encerradaEm: '2026-12-10T12:00:00.000Z' } }, 'GET /api/manuscritos': { corpo: [] } })
    emRota('/r/RQ/submeter')
    expect(await screen.findByText('Esta revista não recebe novas submissões.')).toBeInTheDocument()
  })

  it('passo 1: continua um rascunho desta revista ou começa do zero', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      'GET /api/revistas/RQ': { corpo: revistaRq },
      'GET /api/manuscritos': { corpo: [resumoBase] },
      'POST /api/manuscritos': { status: 201, corpo: emRascunho },
      [`GET /api/manuscritos/${ID}`]: { corpo: emRascunho },
    })
    emRota('/r/RQ/submeter')
    expect(await screen.findByRole('link', { name: resumoBase.titulo })).toHaveAttribute('href', `/r/RQ/submeter/${ID}`)
    preencher('Título', 'Novo título fictício')
    clicar('Começar')
    expect(await screen.findByRole('heading', { name: 'Texto em seções' })).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ sigla: 'RQ', titulo: 'Novo título fictício' })
  })

  it('passos 2 a 4: salva a cada passo, confere o que falta, exige a confirmação e envia', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      'GET /api/revistas/RQ': { corpo: revistaRq },
      [`GET /api/manuscritos/${ID}`]: { corpo: emRascunho },
      [`PUT /api/manuscritos/${ID}/rascunho`]: { corpo: emRascunho },
      [`POST /api/manuscritos/${ID}/submeter`]: { corpo: enviado },
    })
    emRota(`/r/RQ/submeter/${ID}`)
    await screen.findByRole('heading', { name: 'Texto em seções' })
    preencher('Introdução', 'Texto da introdução.')
    clicar('Continuar')
    expect(await screen.findByRole('heading', { name: 'Dados de publicação' })).toBeInTheDocument()
    preencher('Palavras-chave', 'adsorção, zeólita, PSA')
    preencher('Afiliação do autor 1', 'Universidade Fictícia')
    clicar('Adicionar autor')
    preencher('Nome do autor 2', 'Beto Coautor')
    clicar('Subir autor 2')
    expect(screen.getByLabelText('Nome do autor 1')).toHaveValue('Beto Coautor')
    clicar('Continuar')
    expect(await screen.findByRole('heading', { name: 'Conferir e enviar' })).toBeInTheDocument()
    expect(screen.getByText(/^Faltam preencher: resumo, afiliação de Beto Coautor/)).toBeInTheDocument()
    expect(screen.getByText(/ficam públicos e permanentes/)).toBeInTheDocument()
    const enviar = screen.getByRole('button', { name: 'Enviar' })
    expect(enviar).toBeDisabled()
    fireEvent.click(screen.getByLabelText('Li o aviso e os coautores concordam com a publicação desses dados.'))
    fireEvent.click(enviar)
    expect(await screen.findByText('Manuscrito enviado. A triagem da revista Revista de Química Fictícia leva até 7 dias.')).toBeInTheDocument()

    const salvos = pedidos.filter((p) => p.metodo === 'PUT')
    expect(salvos).toHaveLength(3)
    expect(salvos.at(-1)?.corpo).toEqual(expect.objectContaining({
      palavrasChave: ['adsorção', 'zeólita', 'PSA'],
      autores: [
        { nome: 'Beto Coautor', afiliacao: '', orcid: '', eu: false },
        { nome: membro.nome, afiliacao: 'Universidade Fictícia', orcid: null, eu: true },
      ],
      secoes: expect.arrayContaining([{ chave: 'introducao', texto: 'Texto da introdução.' }]),
    }))
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ cienciaDadosPublicos: true })
  })

  it('passo 2: todos os campos de publicação vão no rascunho salvo', async () => {
    const comTres = { ...emRascunho, rascunho: { ...rascunho, autores: [...rascunho.autores, { nome: 'Caio Coautor', afiliacao: null, orcid: null, eu: false }, { nome: 'Duda Coautora', afiliacao: null, orcid: null, eu: false }] } }
    const pedidos = simularApi({
      ...comoMembro,
      'GET /api/revistas/RQ': { corpo: revistaRq },
      [`GET /api/manuscritos/${ID}`]: { corpo: comTres },
      [`PUT /api/manuscritos/${ID}/rascunho`]: { corpo: comTres },
    })
    emRota(`/r/RQ/submeter/${ID}`)
    await screen.findByRole('heading', { name: 'Texto em seções' })
    preencher('Título', 'Título revisto fictício')
    clicar('Continuar')
    await screen.findByRole('heading', { name: 'Dados de publicação' })
    preencher('Resumo', 'Resumo fictício.')
    preencher('Licença', 'CC0-1.0')
    preencher('Declaração de conflito de interesses', 'Nenhum.')
    preencher('Resumo em linguagem simples', 'Texto simples.')
    expect(screen.getByText(/^14 de 600 caracteres/)).toBeInTheDocument()
    preencher('ORCID do autor 2 (opcional)', '0000-0002-1825-0097')
    clicar('Remover autor 3')
    clicar('Salvar rascunho')
    await screen.findByText('Rascunho salvo.')
    expect(pedidos.filter((p) => p.metodo === 'PUT').at(-1)?.corpo).toEqual(expect.objectContaining({
      titulo: 'Título revisto fictício',
      resumo: 'Resumo fictício.',
      licenca: 'CC0-1.0',
      declaracaoConflito: 'Nenhum.',
      resumoSimples: 'Texto simples.',
      autores: [rascunho.autores[0], { nome: 'Caio Coautor', afiliacao: null, orcid: '0000-0002-1825-0097', eu: false }],
    }))
  })

  it('mostra o que corrigir, ou a falha com o rascunho guardado', async () => {
    let falha = { status: 400, corpo: erro('entrada_invalida', 'Confira.', [{ campo: 'manuscrito', mensagem: 'Use de 3 a 6 palavras-chave.' }]) }
    simularApi({
      ...comoMembro,
      'GET /api/revistas/RQ': { corpo: revistaRq },
      [`GET /api/manuscritos/${ID}`]: { corpo: emRascunho },
      [`PUT /api/manuscritos/${ID}/rascunho`]: { corpo: emRascunho },
      [`POST /api/manuscritos/${ID}/submeter`]: () => falha,
    })
    emRota(`/r/RQ/submeter/${ID}`)
    await screen.findByRole('heading', { name: 'Texto em seções' })
    clicar('Salvar rascunho')
    expect(await screen.findByText('Rascunho salvo.')).toBeInTheDocument()
    clicar('Continuar')
    await screen.findByRole('heading', { name: 'Dados de publicação' })
    clicar('Continuar')
    await screen.findByRole('heading', { name: 'Conferir e enviar' })
    fireEvent.click(screen.getByRole('checkbox'))
    clicar('Enviar')
    expect(await screen.findByText('Use de 3 a 6 palavras-chave.')).toBeInTheDocument()
    falha = { status: 500, corpo: erro('erro_interno', 'Algo deu errado.') }
    clicar('Enviar')
    expect(await screen.findByText('Não conseguimos enviar. Seu rascunho está guardado; tente de novo.')).toBeInTheDocument()
    clicar('Voltar')
    expect(await screen.findByRole('heading', { name: 'Dados de publicação' })).toBeInTheDocument()
  })

  it('manuscrito já enviado não volta aos passos', async () => {
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ': { corpo: revistaRq }, [`GET /api/manuscritos/${ID}`]: { corpo: enviado } })
    emRota(`/r/RQ/submeter/${ID}`)
    expect(await screen.findByRole('link', { name: 'Abrir o manuscrito' })).toHaveAttribute('href', `/m/${ID}`)
  })
})

describe('acompanhar o manuscrito (FL-002, RF-005, RF-006)', () => {
  it('mostra a etapa, a linha do tempo com o revisor só pelo número e as versões fixas', async () => {
    const versao = {
      numero: 1, titulo: 'Adsorção fictícia em zeólita', resumo: 'Resumo fictício.', palavrasChave: ['adsorção', 'PSA', 'zeólita'],
      licenca: 'CC-BY-4.0', declaracaoConflito: 'Nenhum.', resumoSimples: 'Simples.',
      secoes: [{ chave: 'introducao', titulo: 'Introdução', texto: 'Texto da introdução.' }],
      autores: [{ nome: membro.nome, afiliacao: 'Universidade Fictícia', orcid: null, correspondente: true }],
      resumoMudancas: null, hashSha256: 'a'.repeat(64), criadaEm: '2026-12-02T15:00:00.000Z',
    }
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: enviado }, [`GET /api/manuscritos/${ID}/versoes/1`]: { corpo: versao } })
    emRota(`/m/${ID}`)
    expect(await screen.findByText('Submetido desde 02/12/2026 · com o editor · prazo 09/12/2026')).toBeInTheDocument()
    expect(screen.getByText('Submetido (V1)')).toBeInTheDocument()
    expect(screen.getByText('Aviso de dados públicos confirmado')).toBeInTheDocument()
    expect(screen.getByText('03/12/2026 · Revisor 1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Versões' }))
    fireEvent.click(await screen.findByRole('link', { name: 'V1' }))
    expect(await screen.findByText('Texto da introdução.')).toBeInTheDocument()
    expect(screen.getByText(/não pode ser alterada/)).toBeInTheDocument()
    expect(screen.getByText(/autor correspondente/)).toBeInTheDocument()
  })

  it('rascunho aberto pela página do manuscrito leva de volta aos passos', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: emRascunho } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Continuar o rascunho' })).toHaveAttribute('href', `/r/RQ/submeter/${ID}`)
  })

  it('sem acesso, a mesma tela de inexistente', async () => {
    simularApi({ ...comoMembro })
    emRota(`/m/${ID}`)
    expect(await screen.findByText('Você não tem acesso a esta página.')).toBeInTheDocument()
  })
})

describe('textos da etapa', () => {
  const base = { ...resumoBase, etapa: 'em_revisao' as const, prazoEm: '2026-12-23T15:00:00.000Z' }
  it('atraso conta dias inteiros e some nas etapas finais', () => {
    expect(diasDeAtraso(base, Date.parse('2026-12-22T15:00:00.000Z'))).toBeNull()
    expect(diasDeAtraso(base, Date.parse('2026-12-23T16:00:00.000Z'))).toBe(1)
    expect(diasDeAtraso(base, Date.parse('2026-12-26T16:00:00.000Z'))).toBe(3)
    expect(diasDeAtraso({ ...base, etapa: 'publicado' }, Date.parse('2027-01-26T16:00:00.000Z'))).toBeNull()
  })
  it('linha da etapa diz com quem está', () => {
    expect(linhaDaEtapa(base, true)).toBe('Em revisão desde 02/12/2026 · com os revisores · prazo 23/12/2026')
    expect(linhaDaEtapa({ ...base, etapa: 'revisao_autor' }, false)).toBe('Em revisão pelo autor desde 02/12/2026 · com o autor · prazo 23/12/2026')
    expect(linhaDaEtapa({ ...base, etapa: 'recusado' }, true)).toBe('Recusado desde 02/12/2026')
  })
})
