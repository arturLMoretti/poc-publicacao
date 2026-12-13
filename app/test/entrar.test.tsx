// Entrar (TRD §4): senha, depois o código quando há segundo fator; o "volta" só aceita caminhos do app.
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { clicar, emRota, erro, logado, membro, preencher, semSessao, simularApi } from './api-falsa'

function sessaoDepoisDeEntrar() {
  let entrou = false
  return {
    entrar: () => {
      entrou = true
    },
    eu: () => (entrou ? { corpo: membro } : { status: 401, corpo: erro('nao_autenticado', 'Entre para continuar.') }),
  }
}

describe('entrar', () => {
  it('entra com e-mail e senha e volta para a tela pedida', async () => {
    const sessao = sessaoDepoisDeEntrar()
    const pedidos = simularApi({
      'GET /api/eu': sessao.eu,
      'POST /api/sessao': () => (sessao.entrar(), { corpo: { segundoFator: false } }),
    })
    emRota('/entrar?volta=%2Fconta')
    await screen.findByText('Entre na sua conta')
    preencher('E-mail', 'ana@exemplo.test')
    preencher('Senha', 'uma senha de teste bem longa')
    clicar('Entrar')
    expect(await screen.findByRole('heading', { name: 'Minha conta' })).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ email: 'ana@exemplo.test', senha: 'uma senha de teste bem longa' })
  })

  it('pede o código quando a conta tem segundo fator', async () => {
    const sessao = sessaoDepoisDeEntrar()
    const pedidos = simularApi({
      'GET /api/eu': sessao.eu,
      'POST /api/sessao': { corpo: { segundoFator: true } },
      'POST /api/sessao/segundo-fator': () => (sessao.entrar(), { status: 204 }),
    })
    emRota('/entrar')
    await screen.findByText('Entre na sua conta')
    preencher('E-mail', 'ana@exemplo.test')
    preencher('Senha', 'senha')
    clicar('Entrar')
    await screen.findByLabelText('Código')
    preencher('Código', '123456')
    clicar('Confirmar')
    expect(await screen.findByRole('heading', { name: 'Publicações' })).toBeInTheDocument()
    expect(pedidos.find((p) => p.caminho === '/api/sessao/segundo-fator')?.corpo).toEqual({ codigo: '123456' })
  })

  it('mostra a mensagem de senha errada', async () => {
    simularApi({ 'GET /api/eu': semSessao, 'POST /api/sessao': { status: 401, corpo: erro('credenciais_invalidas', 'E-mail ou senha incorretos.') } })
    emRota('/entrar')
    await screen.findByText('Entre na sua conta')
    preencher('E-mail', 'ana@exemplo.test')
    preencher('Senha', 'errada')
    clicar('Entrar')
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  })

  it('ignora um "volta" que aponta para fora do app', async () => {
    const sessao = sessaoDepoisDeEntrar()
    simularApi({ 'GET /api/eu': sessao.eu, 'POST /api/sessao': () => (sessao.entrar(), { corpo: { segundoFator: false } }) })
    emRota('/entrar?volta=%2F%2Foutro.site')
    await screen.findByText('Entre na sua conta')
    preencher('E-mail', 'ana@exemplo.test')
    preencher('Senha', 'senha')
    clicar('Entrar')
    expect(await screen.findByRole('heading', { name: 'Publicações' })).toBeInTheDocument()
  })

  it('quem já entrou vai direto para o início', async () => {
    simularApi({ 'GET /api/eu': logado(membro) })
    emRota('/entrar')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Publicações' })).toBeInTheDocument())
  })
})
