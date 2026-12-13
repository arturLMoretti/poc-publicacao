// Estados comuns a todas as telas (docs/02-fluxos.md).
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '@/ErrorBoundary'
import { ErroInesperado, FaixaSemConexao, SemAcesso, textoSemConexao } from '@/estados'
import { emRota, logado, membro, simularApi } from './api-falsa'

describe('sem permissão ou inexistente', () => {
  it('mostra a mesma mensagem e o caminho de volta', () => {
    render(<MemoryRouter><SemAcesso /></MemoryRouter>)
    expect(screen.getByText('Você não tem acesso a esta página.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/')
  })

  it('endereço desconhecido cai nessa tela, dentro da moldura', async () => {
    simularApi({ 'GET /api/eu': logado(membro) })
    emRota('/m/qualquer-coisa')
    expect(await screen.findByText('Você não tem acesso a esta página.')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
  })
})

describe('tela inicial', () => {
  it('mostra as publicações, vazias por enquanto', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/publicacoes?pagina=1': { corpo: { itens: [], proxima: null } } })
    emRota('/')
    expect(await screen.findByRole('heading', { name: 'Publicações' })).toBeInTheDocument()
    expect(await screen.findByText('Ainda não há publicações')).toBeInTheDocument()
  })
})

describe('erro inesperado', () => {
  it('oferece nova tentativa', () => {
    const tentar = vi.fn()
    render(<ErroInesperado onTentarDeNovo={tentar} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo em instantes.')
    act(() => screen.getByRole('button', { name: 'Tentar de novo' }).click())
    expect(tentar).toHaveBeenCalledOnce()
  })

  it('o erro de uma tela não derruba o app, e a tela volta ao tentar de novo', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let quebrar = true
    function Tela() {
      if (quebrar) throw new Error('falhou')
      return <p>Tela de volta</p>
    }
    render(<ErrorBoundary><Tela /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    quebrar = false
    act(() => screen.getByRole('button', { name: 'Tentar de novo' }).click())
    expect(screen.getByText('Tela de volta')).toBeInTheDocument()
  })

  it('trocar de tela limpa o erro', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let quebrar = true
    function Tela() {
      if (quebrar) throw new Error('falhou')
      return <p>Outra tela</p>
    }
    const { rerender } = render(<ErrorBoundary reset="/a"><Tela /></ErrorBoundary>)
    quebrar = false
    rerender(<ErrorBoundary reset="/b"><Tela /></ErrorBoundary>)
    expect(screen.getByText('Outra tela')).toBeInTheDocument()
  })
})

describe('sem conexão', () => {
  it('mostra a faixa quando a rede cai e some quando volta', () => {
    render(<FaixaSemConexao />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    act(() => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      dispatchEvent(new Event('offline'))
    })
    expect(screen.getByRole('status')).toHaveTextContent(textoSemConexao)
    act(() => {
      dispatchEvent(new Event('online'))
    })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
