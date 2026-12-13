// Telas da segunda rodada (RF-013, RF-014, RF-015, RF-027; FL-003, FL-013): reenviar com a carta e os avisos,
// ler e exportar a carta enviada, e o revisor conferir a nova versão.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { cartaEnviada as esquemaCarta } from '@poc/compartilhado/carta.ts'
import { cartaEmTexto, linhaDaDecisao, prazoVencido, rotuloAcao, rotuloMarca } from '@/carta/textos'
import { clicar, emRota, erro, logado, membro, preencher, simularApi } from './api-falsa'
import { dia, ID, manuscritoDeTeste, versaoDeTeste } from './dados-segunda-rodada'

const comoMembro = { 'GET /api/eu': logado(membro) }
const futuro = new Date(Date.now() + 10 * 86400000).toISOString()
const intro = (texto: string) => ({ chave: 'introducao', titulo: 'Introdução', texto })
const TEXTO_V1 = 'Texto fictício da Introdução sobre a coluna.'

const pontoBase = { numeroRevisor: 1, numero: 1, tipo: 'maior', secao: 'introducao', trecho: 'sobre a coluna', versao: 1, inicio: 30, fim: 44 }
const pontos = [
  { ...pontoBase, rotulo: 'R1.1', texto: 'Falta o controle fictício.', resposta: null },
  { ...pontoBase, rotulo: 'R2.1', numeroRevisor: 2, tipo: 'menor', texto: 'Citar a fonte.', inicio: 60, fim: 70, resposta: null },
]

const carta = (extra: object = {}) => ({
  rodada: 1, versao: 1, decisao: 'revisao_maior', mensagem: 'Responda aos dois revisores.', prazoRespostaEm: futuro,
  texto: { titulo: 'Adsorção fictícia em zeólita', resumo: 'Resumo fictício.', palavrasChave: ['a', 'b', 'c'], declaracaoConflito: 'Nenhum.', resumoSimples: 'Simples.', secoes: [intro(TEXTO_V1)] },
  secoesAnteriores: [intro(TEXTO_V1)], pontos, rotulosAnteriores: [], avisos: [], ...extra,
})

describe('textos da segunda rodada', () => {
  it('decisão, prazo, ação e marca', () => {
    expect(linhaDaDecisao('revisao_menor', '2027-01-10T15:00:00.000Z')).toBe('O editor pediu revisão menor. Você pode reenviar até 10/01/2027.')
    expect(linhaDaDecisao('aceitar', null)).toBe('O editor pediu uma nova versão.')
    expect(prazoVencido(null)).toBe(false)
    expect(prazoVencido('2026-01-01T00:00:00.000Z')).toBe(true)
    expect(rotuloAcao(null)).toBe('Sem resposta')
    expect(rotuloMarca('parcial')).toBe('Parcialmente atendido')
    expect(rotuloMarca(null)).toBe('Sem marca')
  })
})

describe('reenviar a nova versão com a carta de resposta (RF-013, RF-014; FL-003)', () => {
  it('mostra a decisão e os avisos ao vivo; "alterei" pede seção e trecho; guarda e envia confirmando os avisos', async () => {
    window.localStorage.clear()
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/carta`]: { corpo: carta() },
      [`PUT /api/manuscritos/${ID}/carta`]: { corpo: carta() },
      [`POST /api/manuscritos/${ID}/versoes`]: { status: 201, corpo: manuscritoDeTeste() },
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste() },
    })
    emRota(`/m/${ID}/reenviar`)
    expect(await screen.findByText(/O editor pediu revisão maior\. Você pode reenviar até/)).toBeInTheDocument()
    expect(screen.getByText('Responda aos dois revisores.')).toBeInTheDocument()
    expect(screen.getByText('R1.1 ainda não tem resposta.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir para R1.1' })).toHaveAttribute('href', '#ponto-R1-1')

    preencher('Introdução', 'Texto fictício da Introdução sobre a coluna, com o controle fictício.')
    fireEvent.change(screen.getByLabelText('Resposta a R1.1'), { target: { value: 'alterei' } })
    preencher('Trecho alterado em R1.1', 'trecho que não existe')
    expect(screen.getByText(/Este trecho não está na seção Introdução da nova versão/)).toBeInTheDocument()
    preencher('Trecho alterado em R1.1', 'com o controle fictício')
    expect(screen.queryByText(/Este trecho não está na seção/)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Resposta a R2.1'), { target: { value: 'discordo' } })
    preencher('Por que você discorda de R2.1', 'A fonte já está em R9.9.')
    expect(screen.getByText('A resposta cita R9.9, que não existe.')).toBeInTheDocument()
    expect(screen.queryByText('R1.1 ainda não tem resposta.')).not.toBeInTheDocument()

    preencher('Resumo das mudanças', 'Incluí o controle pedido por R1.1.')
    expect(window.localStorage.getItem(`poc:resumo-mudancas:${ID}`)).toBe('Incluí o controle pedido por R1.1.')
    clicar('Guardar a carta')
    expect(await screen.findByText(/Carta guardada às/)).toBeInTheDocument()
    const guardada = pedidos.find((p) => p.metodo === 'PUT')
    expect(guardada?.corpo).toMatchObject({
      texto: { palavrasChave: ['a', 'b', 'c'], secoes: [{ chave: 'introducao', texto: 'Texto fictício da Introdução sobre a coluna, com o controle fictício.' }] },
      respostas: [
        { ponto: 'R1.1', acao: 'alterei', secao: 'introducao', trecho: 'com o controle fictício' },
        { ponto: 'R2.1', acao: 'discordo', texto: 'A fonte já está em R9.9.', secao: null, trecho: null },
      ],
    })

    clicar('Enviar a nova versão')
    expect(screen.getByText('Enviar mesmo assim? Os avisos ficam registrados na linha do tempo.')).toBeInTheDocument()
    clicar('Voltar e corrigir')
    clicar('Enviar a nova versão')
    clicar('Enviar com os avisos')
    expect(await screen.findByText('Nova versão enviada. O editor foi avisado e a revisão recomeça.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ resumoMudancas: 'Incluí o controle pedido por R1.1.', confirmarAvisos: true })
    expect(window.localStorage.getItem(`poc:resumo-mudancas:${ID}`)).toBeNull()
  })

  it('sem avisos na tela, envia direto; se a API achar avisos, pede a confirmação', async () => {
    window.localStorage.setItem(`poc:resumo-mudancas:${ID}`, 'Resumo guardado.')
    const respondidos = pontos.map((p) => ({ ...p, resposta: { acao: 'esclareci', texto: 'Expliquei.', secao: null, trecho: null } }))
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/carta`]: { corpo: carta({ pontos: respondidos }) },
      [`PUT /api/manuscritos/${ID}/carta`]: { corpo: carta({ pontos: respondidos }) },
      [`POST /api/manuscritos/${ID}/versoes`]: { status: 409, corpo: erro('conflito', 'Conflito.', [{ campo: 'avisos', mensagem: 'R1.1 ainda não tem resposta.' }]) },
    })
    emRota(`/m/${ID}/reenviar`)
    expect(await screen.findByText('Nenhum aviso na carta.')).toBeInTheDocument()
    expect(screen.getByLabelText('Resumo das mudanças')).toHaveValue('Resumo guardado.')
    clicar('Enviar a nova versão')
    expect(await screen.findByText('Enviar mesmo assim? Os avisos ficam registrados na linha do tempo.')).toBeInTheDocument()
    expect(screen.getByText('R1.1 ainda não tem resposta.')).toBeInTheDocument()
  })

  it('erro ao guardar aparece na tela', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/carta`]: { corpo: carta() },
      [`PUT /api/manuscritos/${ID}/carta`]: { status: 400, corpo: erro('entrada_invalida', 'Corrija.', [{ campo: 'respostas', mensagem: 'O ponto R7.1 não é desta rodada.' }]) },
    })
    emRota(`/m/${ID}/reenviar`)
    await screen.findByRole('button', { name: 'Guardar a carta' })
    clicar('Guardar a carta')
    expect(await screen.findByText('O ponto R7.1 não é desta rodada.')).toBeInTheDocument()
  })

  it('prazo vencido: avisa e não oferece enviar', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}/carta`]: { corpo: carta({ prazoRespostaEm: '2026-01-05T15:00:00.000Z' }) } })
    emRota(`/m/${ID}/reenviar`)
    expect(await screen.findByRole('alert')).toHaveTextContent('O prazo para reenviar terminou em 05/01/2026. Fale com o editor para reabrir.')
    expect(screen.queryByRole('button', { name: 'Enviar a nova versão' })).not.toBeInTheDocument()
  })

  it('fora da revisão pelo autor, mostra o motivo', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}/carta`]: { status: 409, corpo: erro('conflito', 'O manuscrito não está esperando uma nova versão.') } })
    emRota(`/m/${ID}/reenviar`)
    expect(await screen.findByText('O manuscrito não está esperando uma nova versão.')).toBeInTheDocument()
  })
})

const cartaEnviada = {
  rodada: 1, versaoAnterior: 1, versaoNova: 2, enviadaEm: dia, resumoMudancas: 'Incluí o controle.', avisosIgnorados: ['R2.1 ainda não tem resposta.'],
  itens: [
    { ...pontoBase, rotulo: 'R1.1', texto: 'Falta o controle fictício.', resposta: { acao: 'alterei', texto: 'Incluí.', secao: 'introducao', trecho: 'com o controle fictício' } },
    { ...pontoBase, rotulo: 'R2.1', numeroRevisor: 2, texto: 'Citar a fonte.', resposta: null },
  ],
}

describe('carta de resposta enviada (RF-027)', () => {
  it('em texto: Revisor, Ponto, Resposta e Mudança, com os avisos do envio', () => {
    const texto = cartaEmTexto(esquemaCarta.parse(cartaEnviada), 'Adsorção fictícia')
    expect(texto).toContain('Rodada 1 · V1 para V2 · enviada em 02/12/2026')
    expect(texto).toContain('Revisor 1 · R1.1 · Introdução\nPonto: Falta o controle fictício.\nTrecho: "sobre a coluna"\nResposta (Alterei): Incluí.\nMudança: Introdução: "com o controle fictício"')
    expect(texto).toContain('Resposta (Sem resposta):\n')
    expect(texto).toContain('Avisos no envio:\n- R2.1 ainda não tem resposta.')
  })

  it('a tela lista a carta, liga a mudança à comparação, baixa em texto e imprime', async () => {
    const criar = vi.fn(() => 'blob:carta')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() }))
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    const clicarLink = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste() }, [`GET /api/manuscritos/${ID}/cartas`]: { corpo: [cartaEnviada] } })
    emRota(`/m/${ID}/cartas`)
    const lida = await screen.findByRole('article', { name: 'Carta da rodada 1' })
    expect(within(lida).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Revisor', 'Ponto', 'Resposta', 'Mudança'])
    expect(within(lida).getByRole('link', { name: 'Ver a mudança de R1.1 na comparação' })).toHaveAttribute('href', `/m/${ID}/comparar?de=1&para=2&secao=introducao`)
    expect(within(lida).getByText('R2.1 ainda não tem resposta.')).toBeInTheDocument()
    clicar('Baixar em texto')
    expect(criar).toHaveBeenCalledOnce()
    expect(clicarLink).toHaveBeenCalledOnce()
    clicar('Imprimir ou salvar em PDF')
    expect(imprimir).toHaveBeenCalledOnce()
  })

  it('sem carta enviada, diz isso', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste() }, [`GET /api/manuscritos/${ID}/cartas`]: { corpo: [] } })
    emRota(`/m/${ID}/cartas`)
    expect(await screen.findByText('Nenhuma carta de resposta enviada ainda.')).toBeInTheDocument()
  })
})

describe('página do manuscrito na segunda rodada (RF-004, RF-013, RF-027)', () => {
  it('o autor em revisão pelo autor vê o caminho para reenviar; com duas versões, comparar e cartas', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste({ etapa: 'revisao_autor' }) } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Preparar a nova versão e a carta de resposta' })).toHaveAttribute('href', `/m/${ID}/reenviar`)
    expect(screen.getByRole('link', { name: 'Comparar versões' })).toHaveAttribute('href', `/m/${ID}/comparar`)
    expect(screen.getByRole('link', { name: 'Cartas de resposta' })).toHaveAttribute('href', `/m/${ID}/cartas`)
  })

  it('com uma versão só e fora da revisão pelo autor, não mostra esses caminhos', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscritoDeTeste({ versoes: [{ numero: 1, criadaEm: dia }] }) } })
    emRota(`/m/${ID}`)
    await screen.findByRole('heading', { name: 'Adsorção fictícia em zeólita' })
    expect(screen.queryByRole('link', { name: 'Comparar versões' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Preparar a nova versão/ })).not.toBeInTheDocument()
  })
})

const parecerV2 = (conferencia: object | null, extra: object = {}) => ({
  resumoTrabalho: null, pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: null, notaEditor: null,
  situacao: 'rascunho', entregueEm: null, salvoEm: null, numeroRevisor: 1, versao: 2, prazoParecerEm: futuro,
  manuscrito: { id: ID, titulo: 'Adsorção fictícia em zeólita' }, pontos: [], conferencia, ...extra,
})
const conferido = (marca: string | null, mudou = true) => ({
  versaoAnterior: 1,
  secoes: [{ chave: 'introducao', titulo: 'Introdução', mudou }],
  pontos: [{
    ...pontoBase, rotulo: 'R1.1', texto: 'Falta o controle fictício.', marca, trechoMudou: true,
    resposta: { acao: 'alterei', texto: 'Incluí.', secao: 'introducao', trecho: 'com o controle fictício' },
  }],
})

describe('o revisor confere a nova versão (RF-015; FL-013)', () => {
  it('mostra as seções comentadas, a resposta do autor, o trecho alterado e marca o atendimento', async () => {
    let parecer = parecerV2(conferido(null))
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: () => ({ corpo: parecer }),
      [`GET /api/manuscritos/${ID}/versoes/1`]: { corpo: versaoDeTeste(1, [intro(TEXTO_V1)]) },
      [`GET /api/manuscritos/${ID}/versoes/2`]: { corpo: versaoDeTeste(2, [intro(`${TEXTO_V1} Com o controle fictício.`)]) },
      [`PUT /api/manuscritos/${ID}/parecer/atendimentos/1`]: () => {
        parecer = parecerV2(conferido('atendido'))
        return { corpo: parecer }
      },
    })
    emRota(`/m/${ID}/parecer`)
    const conferir = await screen.findByRole('region', { name: 'Conferir a nova versão (V2)' })
    expect(within(conferir).getByText('Introdução · mudou')).toBeInTheDocument()
    expect(within(conferir).getByText('Trecho alterado. Texto original: “sobre a coluna”')).toBeInTheDocument()
    expect(within(conferir).getByText('Na nova versão: “com o controle fictício”')).toBeInTheDocument()
    expect(within(conferir).getByText('Marque o atendimento de 1 ponto para entregar.')).toBeInTheDocument()
    expect(within(conferir).getByRole('link', { name: 'Comparar V1 e V2' })).toHaveAttribute('href', `/m/${ID}/comparar?de=1&para=2`)
    clicar('Mostrar as mudanças nas seções comentadas')
    expect(await within(conferir).findByLabelText(/incluído: .*controle/)).toBeInTheDocument()
    clicar('Esconder as mudanças')
    fireEvent.change(within(conferir).getByLabelText('Atendimento de R1.1'), { target: { value: 'atendido' } })
    expect(await within(conferir).findByText('Todos os seus pontos estão marcados.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ marca: 'atendido' })
  })

  it('sem mudança nas seções comentadas, diz isso; erro ao marcar aparece', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: parecerV2(conferido(null, false)) },
      [`GET /api/manuscritos/${ID}/versoes/2`]: { corpo: versaoDeTeste(2, [intro(TEXTO_V1)]) },
      [`PUT /api/manuscritos/${ID}/parecer/atendimentos/1`]: { status: 409, corpo: erro('conflito', 'Este parecer já foi entregue.') },
    })
    emRota(`/m/${ID}/parecer`)
    expect(await screen.findByText('O autor não alterou as seções que você comentou.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Atendimento de R1.1'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Atendimento de R1.1'), { target: { value: 'parcial' } })
    expect(await screen.findByText('Este parecer já foi entregue.')).toBeInTheDocument()
  })

  it('o parecer entregue mostra as marcas de atendimento', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: parecerV2(conferido('nao_atendido'), { situacao: 'entregue', entregueEm: dia, recomendacao: 'aceitar' }) },
    })
    emRota(`/m/${ID}/parecer`)
    expect(await screen.findByRole('heading', { name: 'Atendimento dos pontos da rodada anterior' })).toBeInTheDocument()
    expect(screen.getByText('R1.1 · Não atendido')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('region', { name: /Conferir a nova versão/ })).not.toBeInTheDocument())
  })
})
