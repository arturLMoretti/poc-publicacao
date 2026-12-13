// Atividade e o número do sino no menu (RF-017).
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { clicar, emRota, erro, logado, membro, simularApi } from './api-falsa'

const novo = { id: '00000000-0000-4000-8000-0000000000a1', tipo: 'lembrete_parecer', texto: 'Faltam 2 dias para entregar o parecer de "Solos do cerrado".', link: '/revisoes', lido: false, criadoEm: '2026-12-12T13:00:00.000Z' }
const lido = { id: '00000000-0000-4000-8000-0000000000a2', tipo: 'manuscrito_submetido', texto: 'Manuscrito recebido.', link: null, lido: true, criadoEm: '2026-12-10T13:00:00.000Z' }

describe('atividade', () => {
  it('lista os avisos, marca "Novo" em texto e mostra o número no menu', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/avisos': { corpo: { avisos: [novo, lido], naoLidos: 1 } }, 'GET /api/avisos/nao-lidos': { corpo: { naoLidos: 1 } } })
    emRota('/atividade')
    expect(await screen.findByText(novo.texto)).toBeInTheDocument()
    expect(screen.getByText('Manuscrito recebido.')).toBeInTheDocument()
    expect(screen.getAllByText('Novo')).toHaveLength(1)
    expect(await screen.findByRole('link', { name: /Atividade, 1 aviso novo/ })).toHaveAttribute('href', '/atividade')
  })

  it('abrir um aviso o marca como lido e segue o link', async () => {
    const pedidos = simularApi({
      'GET /api/eu': logado(membro),
      'GET /api/avisos': { corpo: { avisos: [novo], naoLidos: 1 } },
      'GET /api/avisos/nao-lidos': { corpo: { naoLidos: 1 } },
      'POST /api/avisos/lidos': { status: 204 },
      'GET /api/revisoes': { corpo: { convites: [] } },
    })
    emRota('/atividade')
    fireEvent.click(await screen.findByRole('link', { name: novo.texto }))
    await waitFor(() => expect(pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/api/avisos/lidos')).toBe(true))
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ ids: [novo.id] })
    expect(await screen.findByRole('heading', { name: 'Revisões' })).toBeInTheDocument()
  })

  it('"Marcar todos como lidos" marca tudo e recarrega', async () => {
    let marcou = false
    const pedidos = simularApi({
      'GET /api/eu': logado(membro),
      'GET /api/avisos': () => ({ corpo: { avisos: [{ ...novo, lido: marcou }], naoLidos: marcou ? 0 : 1 } }),
      'GET /api/avisos/nao-lidos': () => ({ corpo: { naoLidos: marcou ? 0 : 1 } }),
      'POST /api/avisos/lidos': () => ((marcou = true), { status: 204 }),
    })
    emRota('/atividade')
    await screen.findByText('Novo')
    clicar('Marcar todos como lidos')
    await waitFor(() => expect(screen.queryByText('Novo')).not.toBeInTheDocument())
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ todos: true })
    expect(screen.queryByRole('button', { name: 'Marcar todos como lidos' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('link', { name: 'Atividade' })).toBeInTheDocument())
  })

  it('falha ao marcar todos mostra a mensagem', async () => {
    simularApi({
      'GET /api/eu': logado(membro),
      'GET /api/avisos': { corpo: { avisos: [novo], naoLidos: 1 } },
      'POST /api/avisos/lidos': { status: 400, corpo: erro('entrada_invalida', 'Pedido inválido.') },
    })
    emRota('/atividade')
    await screen.findByText('Novo')
    clicar('Marcar todos como lidos')
    expect(await screen.findByRole('alert')).toHaveTextContent('Pedido inválido.')
  })

  it('sem avisos mostra o estado vazio, e erro na contagem deixa o menu sem número', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/avisos': { corpo: { avisos: [], naoLidos: 0 } } })
    emRota('/atividade')
    expect(await screen.findByText('Nenhum aviso por enquanto.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Atividade' })).toBeInTheDocument()
  })

  it('erro ao carregar mostra a mensagem', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/avisos': { status: 500, corpo: erro('erro_interno', 'Algo deu errado.') } })
    emRota('/atividade')
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado.')
  })
})
