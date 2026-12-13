// Roteiro de revisão por seção (RF-026; FL-012, FL-014): o admin escreve na Gestão e o revisor lê ao lado da seção.
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { admin, clicar, emRota, erro, logado, membro, preencher, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000c1'
const METODOS = 'Confira se dá para repetir o experimento fictício.'
const dia = '2026-12-02T15:00:00.000Z'

async function abrirRoteiro(rotas: Parameters<typeof simularApi>[0]) {
  const pedidos = simularApi({
    'GET /api/eu': logado(admin), 'GET /api/convites': { corpo: [] }, 'GET /api/pessoas': { corpo: [] }, 'GET /api/revistas': { corpo: [revistaRq] }, ...rotas,
  })
  emRota('/gestao')
  fireEvent.click(await screen.findByRole('tab', { name: 'Revistas' }))
  fireEvent.click(await screen.findByRole('button', { name: `Roteiro de revisão de ${revistaRq.nome}` }))
  return pedidos
}

describe('gestão: roteiro de revisão', () => {
  it('mostra o roteiro atual, manda todas as seções e avisa que salvou', async () => {
    const pedidos = await abrirRoteiro({
      'GET /api/revistas/RQ/roteiro': { corpo: [{ secao: 'metodos', orientacao: METODOS }] },
      'PUT /api/revistas/RQ/roteiro': (corpo) => ({ corpo: (corpo as { secoes: unknown[] }).secoes }),
    })
    expect(await screen.findByRole('heading', { name: `Roteiro de revisão de ${revistaRq.nome}` })).toBeInTheDocument()
    expect(await screen.findByLabelText('Materiais e métodos')).toHaveValue(METODOS)
    expect(screen.getByLabelText('Introdução')).toHaveValue('')
    preencher('Introdução', 'Veja se o objetivo fictício está claro.')
    preencher('Materiais e métodos', '')
    clicar('Salvar roteiro')
    expect(await screen.findByText('Roteiro salvo.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({
      secoes: [
        { secao: 'introducao', orientacao: 'Veja se o objetivo fictício está claro.' },
        { secao: 'metodos', orientacao: '' },
        { secao: 'resultados', orientacao: '' },
        { secao: 'conclusao', orientacao: '' },
        { secao: 'revisao', orientacao: '' },
        { secao: 'agradecimentos', orientacao: '' },
      ],
    })
  })

  it('mostra o erro da API e não fecha o roteiro', async () => {
    await abrirRoteiro({
      'GET /api/revistas/RQ/roteiro': { corpo: [] },
      'PUT /api/revistas/RQ/roteiro': { status: 400, corpo: erro('entrada_invalida', 'Confira os campos.', [{ campo: 'secoes', mensagem: 'Use no máximo 2000 caracteres em cada seção.' }]) },
    })
    await screen.findByLabelText('Introdução')
    clicar('Salvar roteiro')
    expect(await screen.findByText('Use no máximo 2000 caracteres em cada seção.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar roteiro' })).toBeInTheDocument()
  })
})

describe('revisor lê o roteiro ao lado da seção', () => {
  const parecer = (roteiro: unknown[]) => ({
    resumoTrabalho: null, pontosMaiores: null, pontosMenores: null, pontosFortes: null, recomendacao: null, notaEditor: null,
    situacao: 'rascunho', entregueEm: null, salvoEm: null, numeroRevisor: 1, versao: 1, prazoParecerEm: null,
    manuscrito: { id: ID, titulo: 'Adsorção fictícia em zeólita' }, pontos: [], roteiro,
  })
  const versao = {
    numero: 1, titulo: 'Adsorção fictícia em zeólita', resumo: null, palavrasChave: [], licenca: 'CC-BY-4.0', declaracaoConflito: null, resumoSimples: null,
    secoes: [
      { chave: 'introducao', titulo: 'Introdução', texto: 'Texto fictício da introdução.' },
      { chave: 'metodos', titulo: 'Materiais e métodos', texto: 'A coluna fictícia operou a 5 bar.' },
    ],
    autores: [], resumoMudancas: null, hashSha256: 'a'.repeat(64), criadaEm: dia,
  }
  const abrir = (roteiro: unknown[]) => {
    simularApi({
      'GET /api/eu': logado(membro),
      [`GET /api/manuscritos/${ID}/parecer`]: { corpo: parecer(roteiro) },
      [`GET /api/manuscritos/${ID}/versoes/1`]: { corpo: versao },
    })
    emRota(`/m/${ID}/parecer`)
  }

  it('a orientação aparece ao lado só da seção que tem roteiro', async () => {
    abrir([{ secao: 'metodos', orientacao: METODOS }])
    const metodos = await screen.findByRole('region', { name: 'Materiais e métodos' })
    const lado = within(metodos).getByRole('complementary', { name: 'O que verificar em Materiais e métodos' })
    expect(lado).toHaveTextContent(METODOS)
    const introducao = screen.getByRole('region', { name: 'Introdução' })
    expect(within(introducao).queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('sem roteiro, nenhuma coluna lateral aparece', async () => {
    abrir([])
    await screen.findByRole('region', { name: 'Materiais e métodos' })
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
