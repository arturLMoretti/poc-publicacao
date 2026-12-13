// Minha conta e ligar o segundo fator (AM-005).
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { chaveDoUri } from '@/conta/LigarSegundoFator'
import { admin, clicar, emRota, erro, logado, membro, preencher, simularApi } from './api-falsa'

const URI = 'otpauth://totp/Publica%C3%A7%C3%A3o:ana%40exemplo.test?secret=JBSWY3DPEHPK3PXP&issuer=Publica%C3%A7%C3%A3o'

describe('minha conta', () => {
  it('mostra os dados e troca a senha', async () => {
    const pedidos = simularApi({ 'GET /api/eu': logado(membro), 'POST /api/eu/senha': { status: 204 } })
    emRota('/conta')
    expect(await screen.findByText('Ana Pesquisadora')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ligar segundo fator' })).toHaveAttribute('href', '/conta/segundo-fator')
    preencher('Senha atual', 'uma senha de teste bem longa')
    preencher('Senha nova', 'outra senha de teste longa')
    clicar('Trocar senha')
    expect(await screen.findByText('Senha trocada. As outras sessões foram encerradas.')).toHaveAttribute('role', 'status')
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/api/eu/senha')?.corpo).toEqual({ senhaAtual: 'uma senha de teste bem longa', senhaNova: 'outra senha de teste longa' })
  })

  it('senha atual errada mostra a mensagem', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'POST /api/eu/senha': { status: 400, corpo: erro('senha_incorreta', 'A senha atual não confere.') } })
    emRota('/conta')
    await screen.findByText('Ana Pesquisadora')
    preencher('Senha atual', 'errada')
    preencher('Senha nova', 'outra senha de teste longa')
    clicar('Trocar senha')
    expect(await screen.findByRole('alert')).toHaveTextContent('A senha atual não confere.')
  })

  it('admin com segundo fator vê "Ligado" e o papel', async () => {
    simularApi({ 'GET /api/eu': logado(admin) })
    emRota('/conta')
    expect(await screen.findByText('Ligado.')).toBeInTheDocument()
    expect(screen.getByText(/· admin/)).toBeInTheDocument()
  })

  it('sair encerra a sessão e volta para Entrar', async () => {
    let saiu = false
    const pedidos = simularApi({
      'GET /api/eu': () => (saiu ? { status: 401, corpo: erro('nao_autenticado', 'Entre para continuar.') } : { corpo: membro }),
      'DELETE /api/sessao': () => ((saiu = true), { status: 204 }),
    })
    emRota('/conta')
    await screen.findByText('Ana Pesquisadora')
    clicar('Sair')
    expect(await screen.findByText('Entre na sua conta')).toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === '/api/sessao')).toBe(true)
  })
})

describe('dados guardados no navegador (AM-014)', () => {
  it('sem sessão, o app apaga o que guardou no navegador e deixa o resto', async () => {
    window.localStorage.setItem('poc:resumo-mudancas:manuscrito-ficticio', 'Resumo fictício das mudanças')
    window.localStorage.setItem('outro-site', 'fica')
    let saiu = false
    simularApi({
      'GET /api/eu': () => (saiu ? { status: 401, corpo: erro('nao_autenticado', 'Entre para continuar.') } : { corpo: membro }),
      'DELETE /api/sessao': () => ((saiu = true), { status: 204 }),
    })
    emRota('/conta')
    await screen.findByText('Ana Pesquisadora')
    expect(window.localStorage.getItem('poc:resumo-mudancas:manuscrito-ficticio')).not.toBeNull()
    clicar('Sair')
    expect(await screen.findByText('Entre na sua conta')).toBeInTheDocument()
    expect(window.localStorage.getItem('poc:resumo-mudancas:manuscrito-ficticio')).toBeNull()
    expect(window.localStorage.getItem('outro-site')).toBe('fica')
    window.localStorage.removeItem('outro-site')
  })
})

describe('ligar o segundo fator', () => {
  it('confirma a senha, mostra QR, chave e códigos, e liga com o código do app', async () => {
    let ligado = false
    const pedidos = simularApi({
      'GET /api/eu': () => ({ corpo: { ...membro, segundoFatorAtivo: ligado } }),
      'POST /api/eu/segundo-fator': { corpo: { uri: URI, codigosRecuperacao: ['aaaa-bbbb', 'cccc-dddd'] } },
      'POST /api/eu/segundo-fator/confirmar': () => ((ligado = true), { status: 204 }),
    })
    emRota('/conta/segundo-fator')
    await screen.findByLabelText('Sua senha')
    preencher('Sua senha', 'uma senha de teste bem longa')
    clicar('Continuar')
    expect(await screen.findByRole('img', { name: 'QR code do segundo fator' })).toBeInTheDocument()
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Códigos de recuperação' })).toHaveTextContent('aaaa-bbbbcccc-dddd')
    preencher('Código do app', '123456')
    clicar('Ligar segundo fator')
    expect(await screen.findByText('Ligado.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.caminho === '/api/eu/segundo-fator/confirmar')?.corpo).toEqual({ codigo: '123456' })
  })

  it('código errado mostra a mensagem e continua na tela', async () => {
    simularApi({
      'GET /api/eu': logado(membro),
      'POST /api/eu/segundo-fator': { corpo: { uri: URI, codigosRecuperacao: [] } },
      'POST /api/eu/segundo-fator/confirmar': { status: 400, corpo: erro('codigo_invalido', 'Código inválido. Confira e tente de novo.') },
    })
    emRota('/conta/segundo-fator')
    await screen.findByLabelText('Sua senha')
    preencher('Sua senha', 'senha')
    clicar('Continuar')
    await screen.findByLabelText('Código do app')
    preencher('Código do app', '000000')
    clicar('Ligar segundo fator')
    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido.')
  })

  it('quem já ligou vê que está ligado', async () => {
    simularApi({ 'GET /api/eu': logado(admin) })
    emRota('/conta/segundo-fator')
    await waitFor(() => expect(screen.getByText('O segundo fator está ligado na sua conta.')).toBeInTheDocument())
  })

  it('a chave sai do endereço do app autenticador', () => {
    expect(chaveDoUri(URI)).toBe('JBSWY3DPEHPK3PXP')
    expect(chaveDoUri('otpauth://totp/x')).toBe('')
  })
})
