// Links de uso único (FL-014, AM-004): aceitar convite e trocar senha pelo link do admin.
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { clicar, emRota, erro, membro, preencher, semSessao, simularApi } from './api-falsa'

const TOKEN = 'a'.repeat(43)
const vencido = { status: 404, corpo: erro('link_invalido', 'Este link é inválido ou venceu. Peça outro ao admin.') }

describe('aceitar convite', () => {
  it('cria a conta com nome e senha e entra no app', async () => {
    let criou = false
    const pedidos = simularApi({
      'GET /api/eu': () => (criou ? { corpo: membro } : semSessao),
      [`GET /api/convites/aberto/${TOKEN}`]: { corpo: { email: 'ana@exemplo.test' } },
      [`POST /api/convites/aberto/${TOKEN}`]: () => ((criou = true), { status: 201, corpo: { segundoFator: false } }),
    })
    emRota(`/convite/${TOKEN}`)
    expect(await screen.findByDisplayValue('ana@exemplo.test')).toHaveAttribute('readonly')
    preencher('Nome completo', 'Ana Pesquisadora')
    preencher('Senha', 'uma senha de teste bem longa')
    clicar('Criar conta')
    expect(await screen.findByRole('heading', { name: 'Publicações' })).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ nome: 'Ana Pesquisadora', senha: 'uma senha de teste bem longa' })
  })

  it('link vencido mostra o aviso e nenhum formulário', async () => {
    simularApi({ 'GET /api/eu': semSessao, [`GET /api/convites/aberto/${TOKEN}`]: vencido })
    emRota(`/convite/${TOKEN}`)
    expect(await screen.findByRole('alert')).toHaveTextContent('Este link é inválido ou venceu.')
    expect(screen.queryByRole('button', { name: 'Criar conta' })).not.toBeInTheDocument()
  })

  it('senha vazada volta com a mensagem do campo', async () => {
    simularApi({
      'GET /api/eu': semSessao,
      [`GET /api/convites/aberto/${TOKEN}`]: { corpo: { email: 'ana@exemplo.test' } },
      [`POST /api/convites/aberto/${TOKEN}`]: {
        status: 400,
        corpo: erro('entrada_invalida', 'Confira os campos indicados.', [{ campo: 'senha', mensagem: 'Esta senha já apareceu em vazamentos. Escolha outra.' }]),
      },
    })
    emRota(`/convite/${TOKEN}`)
    await screen.findByDisplayValue('ana@exemplo.test')
    preencher('Nome completo', 'Ana Pesquisadora')
    preencher('Senha', 'senha vazada bem longa')
    clicar('Criar conta')
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta senha já apareceu em vazamentos. Escolha outra.')
  })
})

describe('trocar senha pelo link', () => {
  it('troca a senha e oferece entrar', async () => {
    const pedidos = simularApi({
      'GET /api/eu': semSessao,
      [`GET /api/troca-senha/${TOKEN}`]: { corpo: { email: 'ana@exemplo.test' } },
      [`POST /api/troca-senha/${TOKEN}`]: { status: 204 },
    })
    emRota(`/troca-senha/${TOKEN}`)
    await screen.findByDisplayValue('ana@exemplo.test')
    preencher('Senha nova', 'outra senha de teste longa')
    clicar('Trocar senha')
    expect(await screen.findByText('Senha trocada. As sessões abertas foram encerradas.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar')
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/api/troca-senha/${TOKEN}`)?.corpo).toEqual({ senha: 'outra senha de teste longa' })
  })

  it('link usado ou vencido mostra o aviso', async () => {
    simularApi({ 'GET /api/eu': semSessao, [`GET /api/troca-senha/${TOKEN}`]: vencido })
    emRota(`/troca-senha/${TOKEN}`)
    expect(await screen.findByRole('alert')).toHaveTextContent('Peça outro ao admin.')
  })
})
