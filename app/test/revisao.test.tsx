// Telas da revisão (RF-007 a RF-012, RF-016; FL-006, FL-007, FL-008, FL-011, FL-012).
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { mensagemInicial } from '@/revisao/Decidir'
import { diasParado, rotuloAlerta, rotuloRecomendacao, textoParado } from '@/revisao/textos'
import { clicar, emRota, logado, membro, preencher, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000c1'
const CID = '00000000-0000-4000-8000-0000000000d1'
const REV = '00000000-0000-4000-8000-0000000000e1'
const comoMembro = { 'GET /api/eu': logado(membro) }
const revista = { sigla: 'RQ', nome: revistaRq.nome }
const dia = '2026-12-02T15:00:00.000Z'

const manuscrito = (etapa: string, meuPapel: string) => ({
  id: ID,
  titulo: 'Adsorção fictícia em zeólita',
  revista,
  etapa,
  etapaDesde: dia,
  prazoEm: null,
  versaoAtual: 1,
  atualizadoEm: dia,
  meuPapel,
  rascunho: null,
  cienciaDadosPublicosEm: dia,
  versoes: [{ numero: 1, criadaEm: dia }],
  eventos: [],
})

const ponto = { rotulo: 'R1.1', numeroRevisor: 1, numero: 1, tipo: 'maior', secao: 'metodos', trecho: 'pressão de 5 bar', texto: 'Justificar a pressão.', versao: 1 }
const parecerEntregue = {
  numeroRevisor: 1, resumoTrabalho: 'Estudo fictício.', pontosMaiores: 'Faltam réplicas.', pontosMenores: null, pontosFortes: null,
  recomendacao: 'revisao_maior', pontos: [ponto], notaEditor: 'Nota só para o editor.', entregueEm: '2026-12-10T15:00:00.000Z',
}
const convite = (extra: object) => ({
  id: CID, revisor: { id: REV, nome: 'Caio Revisor' }, numeroRevisor: null, situacao: 'pendente', alerta: null,
  prazoAceiteEm: '2026-12-07T15:00:00.000Z', prazoParecerEm: null, respondidoEm: null, temConflito: null,
  descricaoConflito: null, motivoRecusa: null, parecer: null, ...extra,
})
const rodada = { numero: 1, versao: 1, decisao: null }

describe('painel da revista (RF-016, FL-006)', () => {
  it('mostra cada etapa com contagem, dias parado, aviso de autor e atraso', async () => {
    const agora = Date.now()
    const item = {
      id: ID, titulo: 'Adsorção fictícia em zeólita', revista, etapa: 'submetido', etapaDesde: new Date(agora - 3 * 86400000).toISOString(),
      prazoEm: new Date(agora - 86400000).toISOString(), versaoAtual: 1, atualizadoEm: dia, souAutor: true,
    }
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ/painel': { corpo: { revista: { ...revista, prazos: revistaRq.prazos }, manuscritos: [item] } } })
    emRota('/r/RQ/painel')
    expect(await screen.findByRole('heading', { name: `Painel · ${revistaRq.nome}` })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Submetido (1)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Em revisão (0)' })).toBeInTheDocument()
    expect(screen.getAllByText('Nada nesta etapa').length).toBe(7)
    expect(screen.getByRole('link', { name: item.titulo })).toHaveAttribute('href', `/m/${ID}`)
    expect(screen.getByText('Parado há 3 dias · você é autor, outro editor cuida deste')).toBeInTheDocument()
    expect(screen.getByText(/atrasado/i)).toBeInTheDocument()
  })

  it('sem manuscritos, diz que a revista ainda não tem nenhum', async () => {
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ/painel': { corpo: { revista: { ...revista, prazos: revistaRq.prazos }, manuscritos: [] } } })
    emRota('/r/RQ/painel')
    expect(await screen.findByText(`Nenhum manuscrito na revista ${revistaRq.nome} ainda.`)).toBeInTheDocument()
  })

  it('quem não é editor da revista vê a tela de sem acesso', async () => {
    simularApi({ ...comoMembro })
    emRota('/r/RQ/painel')
    expect(await screen.findByText('Você não tem acesso a esta página.')).toBeInTheDocument()
  })

  it('a página da revista leva o editor ao painel', async () => {
    simularApi({ ...comoMembro, 'GET /api/revistas/RQ': { corpo: { ...revistaRq, souEditor: true } } })
    emRota('/r/RQ')
    expect(await screen.findByRole('link', { name: 'Painel dos manuscritos' })).toHaveAttribute('href', '/r/RQ/painel')
  })
})

describe('triagem e convites na página do manuscrito (RF-007, RF-008; FL-006, FL-007)', () => {
  it('abrir um submetido registra o recebimento e passa para a triagem', async () => {
    let etapa = 'submetido'
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: () => ({ corpo: manuscrito(etapa, 'editor') }),
      [`POST /api/manuscritos/${ID}/triagem`]: () => {
        etapa = 'triagem'
        return { corpo: manuscrito('triagem', 'editor') }
      },
      [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } },
    })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('button', { name: 'Recusar na triagem' })).toBeInTheDocument()
    expect(pedidos.filter((p) => p.metodo === 'POST')).toEqual([{ metodo: 'POST', caminho: `/api/manuscritos/${ID}/triagem`, corpo: { acao: 'receber' } }])
    expect(await screen.findByText('Nenhum revisor convidado ainda.')).toBeInTheDocument()
  })

  it('recusa na triagem com motivo', async () => {
    let etapa = 'triagem'
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: () => ({ corpo: manuscrito(etapa, 'editor') }),
      [`POST /api/manuscritos/${ID}/triagem`]: () => {
        etapa = 'recusado'
        return { corpo: manuscrito('recusado', 'editor') }
      },
      [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } },
    })
    emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar na triagem' }))
    preencher('Motivo da recusa', 'Fora do escopo da revista.')
    clicar('Confirmar a recusa')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Recusar na triagem' })).not.toBeInTheDocument())
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ acao: 'recusar', motivo: 'Fora do escopo da revista.' })
  })

  it('busca revisores, mostra bloqueio e alerta, convida e cancela', async () => {
    let convites: object[] = [convite({ id: '00000000-0000-4000-8000-0000000000d2', revisor: { id: REV, nome: 'Duda Revisora' }, situacao: 'recusado', motivoRecusa: 'Sem tempo.' })]
    const candidatos = [
      { id: REV, nome: 'Caio Revisor', afiliacao: 'Universidade Fictícia', bloqueio: null, alerta: 'mesma_afiliacao' },
      { id: '00000000-0000-4000-8000-0000000000e2', nome: 'Ana Pesquisadora', afiliacao: null, bloqueio: 'autor', alerta: null },
    ]
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('em_revisao', 'editor') },
      [`GET /api/manuscritos/${ID}/revisao`]: () => ({ corpo: { rodada, convites } }),
      [`GET /api/manuscritos/${ID}/candidatos?busca=Caio`]: { corpo: candidatos },
      [`GET /api/manuscritos/${ID}/candidatos?busca=Zeca`]: { corpo: [] },
      [`POST /api/manuscritos/${ID}/convites`]: () => {
        convites = [...convites, convite({ alerta: 'mesma_afiliacao' })]
        return { status: 201, corpo: { rodada, convites } }
      },
      [`DELETE /api/revisoes/${CID}`]: () => {
        convites = convites.slice(0, 1)
        return { corpo: { rodada, convites } }
      },
    })
    emRota(`/m/${ID}`)
    expect(await screen.findByText('Motivo da recusa: Sem tempo.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Decidir' })).toHaveAttribute('href', `/m/${ID}/decisao`)

    preencher('Nome do revisor', 'Zeca')
    clicar('Buscar revisores')
    expect(await screen.findByText('Nenhum revisor da revista com esse nome.')).toBeInTheDocument()

    preencher('Nome do revisor', 'Caio')
    clicar('Buscar revisores')
    expect(await screen.findByText('Universidade Fictícia · Mesma afiliação de um autor')).toBeInTheDocument()
    expect(screen.getByText('É autor do manuscrito')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Convidar Ana Pesquisadora' })).toBeDisabled()
    clicar('Convidar Caio Revisor')
    expect(await screen.findByRole('button', { name: 'Cancelar o convite de Caio Revisor' })).toBeInTheDocument()
    expect(screen.getByText('Convite enviado a Caio Revisor. Prazo para aceitar: 07/12/2026, 12:00.')).toBeInTheDocument()
    expect(screen.getByText(/aguardando resposta · responde até 07\/12\/2026/)).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ revisorId: REV })

    clicar('Cancelar o convite de Caio Revisor')
    expect(screen.getByText('Cancelar o convite de Caio Revisor? Se houver rascunho de parecer, ele é descartado.')).toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'DELETE')).toBe(false)
    clicar('Confirmar o cancelamento')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancelar o convite de Caio Revisor' })).not.toBeInTheDocument())
    expect(pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === `/api/revisoes/${CID}`)).toBe(true)
  })

  it('mostra o erro quando o convite é recusado pela API', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('triagem', 'editor') },
      [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada: null, convites: [] } },
      [`GET /api/manuscritos/${ID}/candidatos?busca=`]: { corpo: [{ id: REV, nome: 'Caio Revisor', afiliacao: null, bloqueio: null, alerta: null }] },
      [`POST /api/manuscritos/${ID}/convites`]: { status: 409, corpo: { codigo: 'conflito', mensagem: 'Caio Revisor já foi convidado nesta rodada.' } },
    })
    emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Buscar revisores' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Convidar Caio Revisor' }))
    expect(await screen.findByText('Caio Revisor já foi convidado nesta rodada.')).toBeInTheDocument()
  })

  it('convite aceito mostra o número, o prazo do parecer e o conflito declarado', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('em_revisao', 'editor') },
      [`GET /api/manuscritos/${ID}/revisao`]: {
        corpo: { rodada, convites: [convite({ numeroRevisor: 1, situacao: 'aceito', prazoParecerEm: '2026-12-28T15:00:00.000Z', temConflito: true, descricaoConflito: 'Fui orientado por um autor.' })] },
      },
    })
    emRota(`/m/${ID}`)
    expect(await screen.findByText('Revisor 1 · aceitou · parecer até 28/12/2026, 12:00')).toBeInTheDocument()
    expect(screen.getByText('Conflito declarado: Fui orientado por um autor.')).toBeInTheDocument()
  })

  it('o revisor vê o link do parecer e não vê a aba Pareceres', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('em_revisao', 'revisor') } })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('link', { name: 'Abrir meu parecer' })).toHaveAttribute('href', `/m/${ID}/parecer`)
    expect(screen.queryByRole('tab', { name: 'Pareceres' })).not.toBeInTheDocument()
  })
})

describe('decisão do editor (RF-012, FL-012)', () => {
  it('mostra os pareceres com a nota, avisa os que faltam e envia a decisão', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/revisao`]: {
        corpo: { rodada, convites: [convite({ numeroRevisor: 1, situacao: 'aceito', parecer: parecerEntregue }), convite({ id: '00000000-0000-4000-8000-0000000000d3' })] },
      },
      [`POST /api/manuscritos/${ID}/decisao`]: { corpo: manuscrito('revisao_autor', 'editor') },
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('revisao_autor', 'editor') },
      [`GET /api/manuscritos/${ID}/pareceres`]: { corpo: [] },
    })
    emRota(`/m/${ID}/decisao`)
    const parecer = await screen.findByRole('article', { name: 'Parecer do Revisor 1' })
    expect(within(parecer).getByText('Revisor 1 · Revisão maior')).toBeInTheDocument()
    expect(within(parecer).getByText('Nota só para o editor.')).toBeInTheDocument()
    expect(within(parecer).getByText('“pressão de 5 bar”')).toBeInTheDocument()
    expect(screen.getByText('Faltam 1 parecer. Decidir agora cancela os convites em aberto.')).toBeInTheDocument()
    expect(screen.getByLabelText('Mensagem ao autor')).toHaveValue('Pontos dos revisores:\nR1.1: Justificar a pressão.')
    fireEvent.change(screen.getByLabelText('Decisão'), { target: { value: 'revisao_maior' } })
    clicar('Enviar a decisão ao autor')
    expect(await screen.findByText("Enviar a decisão 'Revisão maior' ao autor? Os pareceres são liberados sem os nomes dos revisores.")).toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false)
    clicar('Confirmar e enviar')
    expect(await screen.findByText('Decisão enviada. O autor já pode ler a decisão e os pareceres.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ decisao: 'revisao_maior', mensagem: 'Pontos dos revisores:\nR1.1: Justificar a pressão.' })
  })

  it('sem parecer entregue, só a recusa aparece', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}/revisao`]: { corpo: { rodada, convites: [convite({}), convite({ id: '00000000-0000-4000-8000-0000000000d3' })] } } })
    emRota(`/m/${ID}/decisao`)
    expect(await screen.findByText('Nenhum parecer entregue. Sem parecer, só é possível recusar.')).toBeInTheDocument()
    expect(screen.getByText('Faltam 2 pareceres. Decidir agora cancela os convites em aberto.')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Decisão')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Recusar'])
  })

  it('a mensagem começa vazia quando não há pontos', () => {
    expect(mensagemInicial({ rodada, convites: [] })).toBe('')
  })
})

describe('convites do revisor (RF-009, FL-007)', () => {
  const meu = {
    id: CID, manuscrito: { id: ID, titulo: 'Adsorção fictícia em zeólita', resumo: 'Resumo fictício.' }, revista,
    situacao: 'pendente', prazoAceiteEm: '2026-12-07T15:00:00.000Z', prazoParecerEm: null, parecer: null,
  }

  it('lista convites pendentes e pareceres em andamento', async () => {
    const outros = [
      { ...meu, id: '00000000-0000-4000-8000-0000000000d4', situacao: 'aceito', prazoAceiteEm: null, prazoParecerEm: '2026-12-28T15:00:00.000Z', parecer: 'rascunho' },
      { ...meu, id: '00000000-0000-4000-8000-0000000000d5', manuscrito: { ...meu.manuscrito, id: '00000000-0000-4000-8000-0000000000c2', titulo: 'Outro fictício' }, situacao: 'aceito', parecer: 'entregue' },
    ]
    simularApi({ ...comoMembro, 'GET /api/revisoes': { corpo: [meu, ...outros] } })
    emRota('/revisoes')
    expect((await screen.findAllByRole('link', { name: meu.manuscrito.titulo }))[0]).toHaveAttribute('href', `/revisoes/${CID}`)
    expect(screen.getByText('Responda até 07/12/2026, 12:00')).toBeInTheDocument()
    expect(screen.getByText('Parecer em rascunho, entrega até 28/12/2026, 12:00')).toBeInTheDocument()
    expect(screen.getByText('Parecer entregue')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Outro fictício' })).toHaveAttribute('href', '/m/00000000-0000-4000-8000-0000000000c2/parecer')
  })

  it('sem convites, diz que não há nenhum', async () => {
    simularApi({ ...comoMembro, 'GET /api/revisoes': { corpo: [] } })
    emRota('/revisoes')
    expect(await screen.findByText('Nenhum convite de revisão no momento.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revisões' })).toHaveAttribute('href', '/revisoes')
  })

  it('aceita com conflito declarado e vai ao parecer', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/revisoes/${CID}`]: { corpo: meu },
      [`POST /api/revisoes/${CID}/resposta`]: { corpo: { ...meu, situacao: 'aceito' } },
    })
    emRota(`/revisoes/${CID}`)
    expect(await screen.findByText('Resumo fictício.')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Tenho conflito de interesses (descreva)'))
    preencher('Descreva o conflito', 'Fui orientado por um autor.')
    clicar('Aceitar o convite')
    await waitFor(() => expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ aceitar: true, temConflito: true, descricaoConflito: 'Fui orientado por um autor.' }))
  })

  it('recusa com motivo e volta às revisões', async () => {
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/revisoes/${CID}`]: { corpo: meu },
      [`POST /api/revisoes/${CID}/resposta`]: { status: 204 },
      'GET /api/revisoes': { corpo: [] },
    })
    emRota(`/revisoes/${CID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar o convite' }))
    preencher('Por que recusa? Só o editor lê.', 'Sem tempo neste mês.')
    clicar('Confirmar a recusa')
    expect(await screen.findByText('Nenhum convite de revisão no momento.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ aceitar: false, motivo: 'Sem tempo neste mês.' })
  })

  it('convite já respondido leva ao parecer; convite que sumiu avisa', async () => {
    simularApi({ ...comoMembro, [`GET /api/revisoes/${CID}`]: { corpo: { ...meu, situacao: 'aceito' } } })
    const { unmount } = emRota(`/revisoes/${CID}`)
    expect(await screen.findByRole('link', { name: 'Abrir o parecer' })).toHaveAttribute('href', `/m/${ID}/parecer`)
    unmount()
    simularApi({ ...comoMembro })
    emRota(`/revisoes/${CID}`)
    expect(await screen.findByText('Este convite não está mais disponível.')).toBeInTheDocument()
  })
})

describe('parecer do revisor (RF-010, RF-011; FL-008)', () => {
  const rascunho = {
    resumoTrabalho: null, pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: null, notaEditor: null,
    situacao: 'rascunho', entregueEm: null, salvoEm: null, numeroRevisor: 1, versao: 1, prazoParecerEm: '2026-12-28T15:00:00.000Z',
    manuscrito: { id: ID, titulo: 'Adsorção fictícia em zeólita' }, pontos: [],
  }
  const versao = {
    numero: 1, titulo: 'Adsorção fictícia em zeólita', resumo: null, palavrasChave: [], licenca: 'CC-BY-4.0', declaracaoConflito: null, resumoSimples: null,
    secoes: [{ chave: 'metodos', titulo: 'Métodos', texto: 'A coluna operou à pressão de 5 bar.' }],
    autores: [], resumoMudancas: null, hashSha256: 'a'.repeat(64), criadaEm: dia,
  }

  it('guarda ao sair do campo e ao escolher a recomendação, prende ponto ao trecho e entrega com confirmação', async () => {
    let parecer: Record<string, unknown> = { ...rascunho }
    const pedidos = simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: () => ({ corpo: parecer }),
      [`GET /api/manuscritos/${ID}/versoes/1`]: { corpo: versao },
      [`PUT /api/manuscritos/${ID}/parecer`]: (corpo) => {
        parecer = { ...parecer, ...(corpo as object), salvoEm: '2026-12-10T13:05:00.000Z' }
        return { corpo: parecer }
      },
      [`POST /api/manuscritos/${ID}/pontos`]: () => {
        parecer = { ...parecer, pontos: [ponto] }
        return { status: 201, corpo: ponto }
      },
      [`DELETE /api/manuscritos/${ID}/pontos/1`]: () => {
        parecer = { ...parecer, pontos: [] }
        return { status: 204 }
      },
      [`POST /api/manuscritos/${ID}/parecer/entregar`]: () => {
        parecer = { ...parecer, situacao: 'entregue', entregueEm: '2026-12-10T15:00:00.000Z' }
        return { corpo: parecer }
      },
    })
    emRota(`/m/${ID}/parecer`)
    expect(await screen.findByText('Você é o Revisor 1 da V1 · entrega até 28/12/2026, 12:00')).toBeInTheDocument()
    expect(await screen.findByText('A coluna operou à pressão de 5 bar.')).toBeInTheDocument()

    const resumo = screen.getByLabelText('Resumo do trabalho')
    fireEvent.change(resumo, { target: { value: 'Estudo fictício.' } })
    fireEvent.blur(resumo)
    expect(await screen.findByText('Salvo às 10:05')).toBeInTheDocument()
    expect(pedidos.filter((p) => p.metodo === 'PUT')[0]?.corpo).toMatchObject({ resumoTrabalho: 'Estudo fictício.', recomendacao: null })

    fireEvent.change(screen.getByLabelText('Recomendação'), { target: { value: 'revisao_maior' } })
    await waitFor(() => expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(2))
    expect(pedidos.filter((p) => p.metodo === 'PUT')[1]?.corpo).toMatchObject({ resumoTrabalho: 'Estudo fictício.', recomendacao: 'revisao_maior' })

    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => ' pressão de 5 bar ' } as Selection)
    clicar('Comentar o trecho selecionado em Métodos')
    expect(screen.getByLabelText('Trecho')).toHaveValue('pressão de 5 bar')
    expect(screen.getByLabelText('Seção')).toHaveValue('metodos')
    preencher('Comentário', 'Justificar a pressão.')
    clicar('Adicionar ponto')
    expect(await screen.findByText('“pressão de 5 bar”')).toBeInTheDocument()
    expect(pedidos.find((p) => p.caminho.endsWith('/pontos'))?.corpo).toEqual({ tipo: 'maior', secao: 'metodos', trecho: 'pressão de 5 bar', texto: 'Justificar a pressão.' })

    clicar('Tirar o ponto R1.1')
    await waitFor(() => expect(screen.queryByText('“pressão de 5 bar”')).not.toBeInTheDocument())

    clicar('Entregar o parecer')
    expect(screen.getByText('Depois de entregue, o parecer não muda. O editor recebe agora.')).toBeInTheDocument()
    clicar('Confirmar a entrega')
    expect(await screen.findByText('Parecer entregue em 10/12/2026, 12:00. Ele não pode mais ser alterado.')).toBeInTheDocument()
    expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Adicionar ponto' })).not.toBeInTheDocument()
  })

  it('mostra o erro da API ao guardar e ao criar ponto', async () => {
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: rascunho },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { corpo: versao },
      [`PUT /api/manuscritos/${ID}/parecer`]: { status: 400, corpo: { codigo: 'entrada_invalida', mensagem: 'Corrija os campos.', campos: [{ campo: 'resumoTrabalho', mensagem: 'O resumo do trabalho tem 5001 caracteres. O limite é 5000.' }] } },
      [`POST /api/manuscritos/${ID}/pontos`]: { status: 400, corpo: { codigo: 'entrada_invalida', mensagem: 'O trecho não foi encontrado na seção Introdução.' } },
    })
    emRota(`/m/${ID}/parecer`)
    fireEvent.blur(await screen.findByLabelText('Resumo do trabalho'))
    expect(await screen.findByText('O resumo do trabalho tem 5001 caracteres. O limite é 5000.')).toBeInTheDocument()
    preencher('Trecho', 'não existe')
    preencher('Comentário', 'Algo.')
    clicar('Adicionar ponto')
    expect(await screen.findByText('O trecho não foi encontrado na seção Introdução.')).toBeInTheDocument()
  })
})

describe('aba Pareceres (RF-012)', () => {
  it('antes da decisão diz quando aparecem; depois mostra rodada, decisão, mensagem e pareceres sem nome', async () => {
    simularApi({ ...comoMembro, [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('em_revisao', 'autor') }, [`GET /api/manuscritos/${ID}/pareceres`]: { corpo: [] } })
    const { unmount } = emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('tab', { name: 'Pareceres' }))
    expect(await screen.findByText('Os pareceres aparecem aqui depois da decisão do editor.')).toBeInTheDocument()
    unmount()

    const liberado = { numeroRevisor: 1, resumoTrabalho: 'Estudo fictício.', pontosMaiores: null, pontosMenores: null, pontosFortes: 'Boa revisão.', recomendacao: 'revisao_menor', pontos: [ponto] }
    simularApi({
      ...comoMembro,
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('revisao_autor', 'autor') },
      [`GET /api/manuscritos/${ID}/pareceres`]: { corpo: [{ numero: 1, versao: 1, decisao: 'revisao_menor', mensagem: 'Ajuste os métodos.', decididaEm: '2026-12-11T15:00:00.000Z', pareceres: [liberado] }] },
    })
    emRota(`/m/${ID}`)
    fireEvent.click(await screen.findByRole('tab', { name: 'Pareceres' }))
    expect(await screen.findByRole('heading', { name: 'Rodada 1 (V1) · Revisão menor · 11/12/2026, 12:00' })).toBeInTheDocument()
    expect(screen.getByText('Ajuste os métodos.')).toBeInTheDocument()
    expect(screen.getByText('Boa revisão.')).toBeInTheDocument()
    expect(screen.queryByText(/confidencial/)).not.toBeInTheDocument()
  })
})

describe('textos da revisão', () => {
  it('dias parado e rótulos', () => {
    const agora = Date.parse('2026-12-05T15:00:00.000Z')
    expect(diasParado('2026-12-05T10:00:00.000Z', agora)).toBe(0)
    expect(textoParado('2026-12-05T10:00:00.000Z', agora)).toBe('Nesta etapa desde hoje')
    expect(textoParado('2026-12-04T10:00:00.000Z', agora)).toBe('Parado há 1 dia')
    expect(rotuloRecomendacao(null)).toBe('Sem recomendação')
    expect(rotuloAlerta('ambos')).toBe('Mesma afiliação e coautoria anterior com um autor')
    expect(rotuloAlerta(null)).toBeNull()
  })
})
