// Textos e passos das telas alinhados com os fluxos (FL-003, FL-007, FL-008, FL-011, FL-012): frase da decisão ao
// autor, convite enviado e aceito, declaração explícita de conflito, confirmações e parecer guardado no aparelho.
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { esquecerParecer, guardarParecer, parecerGuardado } from '@/revisao/rascunhoParecer'
import { fraseDaDecisao, textoConviteEnviado } from '@/revisao/textos'
import { textoConviteAceito } from '@/revisao/ResponderConvite'
import { clicar, emRota, erro, logado, membro, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000a1'
const CID = '00000000-0000-4000-8000-0000000000c1'
const REV = '00000000-0000-4000-8000-0000000000e1'
const dia = '2026-12-01T15:00:00.000Z'
const revista = { sigla: 'RQ', nome: revistaRq.nome }
const comoMembro = { 'GET /api/eu': logado(membro) }

const manuscrito = (etapa: string, meuPapel: string) => ({
  id: ID, titulo: 'Adsorção fictícia em zeólita', revista, etapa, etapaDesde: dia, prazoEm: null, versaoAtual: 1, atualizadoEm: dia,
  meuPapel, rascunho: null, cienciaDadosPublicosEm: dia, versoes: [{ numero: 1, criadaEm: dia }], eventos: [],
})

const rodadaDecidida = (decisao: string) => ({ numero: 1, versao: 1, decisao, mensagem: 'Mensagem fictícia do editor.', decididaEm: '2026-12-11T15:00:00.000Z', pareceres: [] })

const convite = (extra: object) => ({
  id: CID, revisor: { id: REV, nome: 'Caio Revisor' }, numeroRevisor: null, situacao: 'pendente', alerta: null,
  prazoAceiteEm: '2026-12-07T15:00:00.000Z', prazoParecerEm: null, respondidoEm: null, temConflito: null,
  descricaoConflito: null, motivoRecusa: null, parecer: null, ...extra,
})

describe('frase da decisão ao autor (FL-003)', () => {
  it('o autor lê se foi aceito ou não; o editor vê só a rodada', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('aceito', 'autor') },
      [`GET /api/manuscritos/${ID}/pareceres`]: { corpo: [rodadaDecidida('aceitar')] },
    })
    const { unmount } = emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('tab', { name: 'Pareceres' }))
    expect(await screen.findByText('Seu manuscrito foi aceito. O editor vai publicá-lo e emitir o registro.')).toBeInTheDocument()
    unmount()

    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('aceito', 'editor') },
      [`GET /api/manuscritos/${ID}/pareceres`]: { corpo: [rodadaDecidida('aceitar')] },
      [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } },
    })
    emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('tab', { name: 'Pareceres' }))
    expect(await screen.findByText('Mensagem fictícia do editor.')).toBeInTheDocument()
    expect(screen.queryByText(/Seu manuscrito/)).not.toBeInTheDocument()
  })

  it('tem frase só para aceitar e recusar', () => {
    expect(fraseDaDecisao('recusar')).toBe('Seu manuscrito não foi aceito nesta revista. Veja a mensagem do editor e os pareceres.')
    expect(fraseDaDecisao('revisao_maior')).toBeNull()
    expect(fraseDaDecisao(null)).toBeNull()
  })
})

describe('convites do editor (FL-007)', () => {
  it('voltar na confirmação mantém o convite', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('em_revisao', 'editor') },
      [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: { numero: 1, versao: 1, decisao: null }, convites: [convite({})] } },
    })
    emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar o convite de Caio Revisor' }))
    clicar('Voltar')
    expect(screen.getByRole('button', { name: 'Cancelar o convite de Caio Revisor' })).toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'DELETE')).toBe(false)
  })

  it('o texto do convite enviado usa o convite pendente da pessoa', () => {
    const pendente = convite({}) as Parameters<typeof textoConviteEnviado>[0][number]
    expect(textoConviteEnviado([pendente], REV)).toBe('Convite enviado a Caio Revisor. Prazo para aceitar: 07/12/2026, 12:00.')
    expect(textoConviteEnviado([{ ...pendente, prazoAceiteEm: null }], REV)).toBe('Convite enviado a Caio Revisor.')
    expect(textoConviteEnviado([{ ...pendente, situacao: 'recusado' }], REV)).toBe('Convite enviado.')
  })
})

describe('decisão do editor (FL-008)', () => {
  it('voltar na confirmação não envia nada', async () => {
    const parecer = {
      numeroRevisor: 1, resumoTrabalho: 'Estudo fictício.', pontosMaiores: null, pontosMenores: null, pontosFortes: null,
      recomendacao: 'aceitar', pontos: [], notaEditor: 'Nota fictícia.', entregueEm: dia,
    }
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: { numero: 1, versao: 1, decisao: null }, convites: [convite({ numeroRevisor: 1, situacao: 'aceito', parecer })] } },
    })
    emRota(`/m/${ID}/decisao`)
    expect(await screen.findByText('Nota confidencial ao editor (o autor não vê)')).toBeInTheDocument()
    clicar('Enviar a decisão ao autor')
    expect(await screen.findByText("Enviar a decisão 'Aceitar' ao autor? Os pareceres são liberados sem os nomes dos revisores.")).toBeInTheDocument()
    clicar('Voltar')
    expect(screen.queryByText(/Os pareceres são liberados/)).not.toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false)
  })
})

describe('resposta ao convite (FL-011)', () => {
  const meu = {
    id: CID, manuscrito: { id: ID, titulo: 'Adsorção fictícia em zeólita', resumo: 'Resumo fictício.' }, revista,
    situacao: 'pendente', prazoAceiteEm: '2026-12-07T15:00:00.000Z', prazoParecerEm: null, parecer: null,
  }

  it('sem escolher a declaração, a API pede a declaração', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/revisoes/${CID}`]: { corpo: meu },
      [`POST /api/revisoes/${CID}/resposta`]: { status: 400, corpo: erro('entrada_invalida', 'Confira os campos indicados.', [{ campo: 'temConflito', mensagem: 'Declare se você tem conflito de interesses.' }]) },
    })
    emRota(`/revisoes/${CID}`)
    expect(await screen.findByText('Declare se você tem conflito de interesses com os autores ou o tema. O editor vê essa declaração.')).toBeInTheDocument()
    clicar('Aceitar o convite')
    expect(await screen.findByText('Declare se você tem conflito de interesses.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ aceitar: true })
  })

  it('aceita sem conflito e o parecer abre com o prazo', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/revisoes/${CID}`]: { corpo: meu },
      [`POST /api/revisoes/${CID}/resposta`]: { corpo: { ...meu, situacao: 'aceito', prazoParecerEm: '2026-12-28T15:00:00.000Z' } },
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { status: 404 },
    })
    emRota(`/revisoes/${CID}`)
    fireEvent.click(await screen.findByLabelText('Não tenho conflito de interesses'))
    clicar('Aceitar o convite')
    expect(await screen.findByText('Convite aceito. O prazo do parecer é 28/12/2026, 12:00.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ aceitar: true, temConflito: false })
  })

  it('sem prazo, só confirma o aceite', () => {
    expect(textoConviteAceito(null)).toBe('Convite aceito.')
  })
})

const rascunho = {
  resumoTrabalho: null, pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: null, notaEditor: null,
  situacao: 'rascunho', entregueEm: null, salvoEm: null, numeroRevisor: 1, versao: 1, prazoParecerEm: '2026-12-28T15:00:00.000Z',
  manuscrito: { id: ID, titulo: 'Adsorção fictícia em zeólita' }, pontos: [],
}

const semRede = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

describe('parecer sem conexão e falha na entrega (FL-012)', () => {
  it('sem conexão guarda no aparelho, desabilita a entrega e envia quando a conexão volta', async () => {
    const rede = semRede()
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { status: 404 },
      [`PUT /api/manuscritos/${ID}/parecer`]: (corpo) => ({ corpo: { ...rascunho, ...(corpo as object), salvoEm: '2026-12-10T13:05:00.000Z' } }),
    })
    emRota(`/m/${ID}/parecer`)
    const resumo = await screen.findByLabelText('Resumo do trabalho')
    fireEvent.change(resumo, { target: { value: 'Escrito sem rede.' } })
    fireEvent.blur(resumo)
    expect(await screen.findByText('Salvo neste aparelho. Enviamos quando a conexão voltar.')).toBeInTheDocument()
    expect(parecerGuardado(ID)?.resumoTrabalho).toBe('Escrito sem rede.')
    expect(pedidos.some((p) => p.metodo === 'PUT')).toBe(false)
    expect(screen.getByRole('button', { name: 'Entregar o parecer' })).toBeDisabled()

    rede.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(await screen.findByText('Salvo às 10:05')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ resumoTrabalho: 'Escrito sem rede.' })
    expect(parecerGuardado(ID)).toBeNull()
  })

  it('rascunho guardado no aparelho vai para a API quando a tela abre com conexão', async () => {
    guardarParecer(ID, { ...rascunho, resumoTrabalho: 'Guardado antes.' })
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { status: 404 },
      [`PUT /api/manuscritos/${ID}/parecer`]: (corpo) => ({ corpo: { ...rascunho, ...(corpo as object), salvoEm: '2026-12-10T13:05:00.000Z' } }),
    })
    emRota(`/m/${ID}/parecer`)
    expect(await screen.findByLabelText('Resumo do trabalho')).toHaveValue('Guardado antes.')
    await waitFor(() => expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ resumoTrabalho: 'Guardado antes.' }))
    expect(await screen.findByText('Salvo às 10:05')).toBeInTheDocument()
  })

  it('queda de rede ao guardar também guarda no aparelho', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { status: 404 },
      [`PUT /api/manuscritos/${ID}/parecer`]: () => {
        throw new TypeError('Failed to fetch')
      },
    })
    emRota(`/m/${ID}/parecer`)
    const fortes = await screen.findByLabelText('Pontos fortes')
    fireEvent.change(fortes, { target: { value: 'Bom desenho.' } })
    fireEvent.blur(fortes)
    expect(await screen.findByText('Salvo neste aparelho. Enviamos quando a conexão voltar.')).toBeInTheDocument()
    expect(parecerGuardado(ID)?.pontosFortes).toBe('Bom desenho.')
    esquecerParecer(ID)
  })

  it('falha na entrega mostra a mensagem do fluxo', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { status: 404 },
      [`PUT /api/manuscritos/${ID}/parecer`]: { corpo: { ...rascunho, salvoEm: '2026-12-10T13:05:00.000Z' } },
      [`POST /api/manuscritos/${ID}/parecer/entregar`]: { status: 500, corpo: erro('erro_interno', 'Algo deu errado. Tente de novo em instantes.') },
    })
    emRota(`/m/${ID}/parecer`)
    fireEvent.click(await screen.findByRole('button', { name: 'Entregar o parecer' }))
    clicar('Confirmar a entrega')
    expect(await screen.findByText('Não conseguimos entregar. Seu rascunho está guardado; tente de novo.')).toBeInTheDocument()
    expect(screen.queryByText('Algo deu errado. Tente de novo em instantes.')).not.toBeInTheDocument()
  })

  it('recusa da API na entrega mostra a falha e o motivo', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { status: 404 },
      [`PUT /api/manuscritos/${ID}/parecer`]: { corpo: { ...rascunho, salvoEm: '2026-12-10T13:05:00.000Z' } },
      [`POST /api/manuscritos/${ID}/parecer/entregar`]: { status: 400, corpo: erro('entrada_invalida', 'Confira os campos indicados.', [{ campo: 'recomendacao', mensagem: 'Escolha uma recomendação para entregar o parecer.' }]) },
    })
    emRota(`/m/${ID}/parecer`)
    fireEvent.click(await screen.findByRole('button', { name: 'Entregar o parecer' }))
    clicar('Confirmar a entrega')
    expect(await screen.findByText('Escolha uma recomendação para entregar o parecer.')).toBeInTheDocument()
    expect(screen.getByText('Não conseguimos entregar. Seu rascunho está guardado; tente de novo.')).toBeInTheDocument()
  })

  it('rascunho guardado inválido é ignorado', () => {
    window.localStorage.setItem(`poc:parecer:${ID}`, '{quebrado')
    expect(parecerGuardado(ID)).toBeNull()
    window.localStorage.setItem(`poc:parecer:${ID}`, JSON.stringify({ resumoTrabalho: 3 }))
    expect(parecerGuardado(ID)).toBeNull()
    esquecerParecer(ID)
  })
})
