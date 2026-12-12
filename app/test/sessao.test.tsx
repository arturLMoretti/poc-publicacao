// Portas de sessão (TRD §4, AM-005): quem não entrou vai para Entrar; admin sem segundo fator vai ligá-lo; Gestão só para admin.
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { admin, clicar, emRota, erro, logado, membro, semSessao, simularApi } from './api-falsa'

describe('portas de sessão', () => {
  it('sem sessão, qualquer tela interna leva para Entrar', async () => {
    simularApi({ 'GET /api/eu': semSessao })
    emRota('/conta')
    expect(await screen.findByText('Entre na sua conta')).toBeInTheDocument()
  })

  it('admin sem segundo fator só vê a tela de ligar o segundo fator', async () => {
    simularApi({ 'GET /api/eu': logado({ ...admin, segundoFatorAtivo: false }) })
    emRota('/gestao')
    expect(await screen.findByRole('heading', { name: 'Ligar o segundo fator' })).toBeInTheDocument()
    expect(screen.getByText('Quem é admin ou editor precisa do segundo fator para usar o app.')).toBeInTheDocument()
  })

  it('membro não vê Gestão no menu e cai em "sem acesso" pelo endereço', async () => {
    simularApi({ 'GET /api/eu': logado(membro) })
    emRota('/gestao')
    expect(await screen.findByText('Você não tem acesso a esta página.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Gestão' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conta' })).toBeInTheDocument()
  })

  it('admin vê Gestão no menu', async () => {
    simularApi({ 'GET /api/eu': logado(admin), 'GET /api/pessoas': { corpo: [] }, 'GET /api/convites': { corpo: [] } })
    emRota('/')
    expect(await screen.findByRole('link', { name: 'Gestão' })).toHaveAttribute('href', '/gestao')
  })

  it('falha da API mostra erro inesperado, e tentar de novo recarrega', async () => {
    let falhar = true
    simularApi({ 'GET /api/eu': () => (falhar ? { status: 500, corpo: erro('erro_interno', 'x') } : { corpo: membro }) })
    emRota('/')
    await screen.findByRole('button', { name: 'Tentar de novo' })
    falhar = false
    clicar('Tentar de novo')
    expect(await screen.findByRole('heading', { name: 'Publicações' })).toBeInTheDocument()
  })
})
