// Gestão (só admin): pessoas com link de troca de senha (AM-004) e convites (FL-014).
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { admin, clicar, emRota, erro, logado, membro, preencher, simularApi } from './api-falsa'

const LINK = { link: `https://localhost/troca-senha/${'b'.repeat(43)}`, expiraEm: '2026-12-13T18:00:00.000Z' }
const pessoaAna = { id: membro.id, nome: membro.nome, email: membro.email, papel: 'membro', segundoFatorAtivo: false, criadaEm: '2026-12-01T12:00:00.000Z' }
const conviteCarla = { id: '00000000-0000-4000-8000-0000000000c1', email: 'carla@exemplo.test', papel: 'membro', expiraEm: '2026-12-19T12:00:00.000Z', criadoEm: '2026-12-12T12:00:00.000Z' }

function abrirConvites() {
  fireEvent.click(screen.getByRole('tab', { name: 'Convites' }))
}

describe('gestão: pessoas', () => {
  it('lista as pessoas e gera o link de troca de senha para copiar', async () => {
    const copiar = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: copiar } })
    simularApi({ 'GET /api/eu': logado(admin), 'GET /api/pessoas': { corpo: [pessoaAna] }, [`POST /api/pessoas/${membro.id}/troca-senha`]: { status: 201, corpo: LINK } })
    emRota('/gestao')
    expect(await screen.findByText('Ana Pesquisadora')).toBeInTheDocument()
    clicar('Gerar link de troca de senha para Ana Pesquisadora')
    expect(await screen.findByText(LINK.link)).toBeInTheDocument()
    expect(screen.getByText(/Vale até 13\/12\/2026, 15:00/)).toBeInTheDocument()
    clicar('Copiar link')
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()
    expect(copiar).toHaveBeenCalledWith(LINK.link)
  })

  it('mostra o erro ao gerar o link de quem foi removido', async () => {
    simularApi({ 'GET /api/eu': logado(admin), 'GET /api/pessoas': { corpo: [pessoaAna] }, [`POST /api/pessoas/${membro.id}/troca-senha`]: { status: 404, corpo: erro('sem_acesso', 'Você não tem acesso a esta página.') } })
    emRota('/gestao')
    await screen.findByText('Ana Pesquisadora')
    clicar('Gerar link de troca de senha para Ana Pesquisadora')
    expect(await screen.findByRole('alert')).toHaveTextContent('Você não tem acesso a esta página.')
  })

  it('mostra o erro quando a lista não carrega', async () => {
    simularApi({ 'GET /api/eu': logado(admin), 'GET /api/pessoas': { status: 500, corpo: erro('erro_interno', 'Algo deu errado. Tente de novo em instantes.') } })
    emRota('/gestao')
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado.')
  })
})

describe('gestão: convites', () => {
  it('convida e mostra o link, e a lista recarrega com o convite novo', async () => {
    let convites: unknown[] = []
    const pedidos = simularApi({
      'GET /api/eu': logado(admin),
      'GET /api/pessoas': { corpo: [] },
      'GET /api/convites': () => ({ corpo: convites }),
      'POST /api/convites': () => ((convites = [conviteCarla]), { status: 201, corpo: { ...LINK, link: 'https://localhost/convite/x' } }),
    })
    emRota('/gestao')
    await screen.findByRole('tab', { name: 'Convites' })
    abrirConvites()
    expect(await screen.findByText('Nenhum convite pendente.')).toBeInTheDocument()
    preencher('E-mail da pessoa', 'carla@exemplo.test')
    fireEvent.change(screen.getByLabelText('Papel'), { target: { value: 'admin' } })
    clicar('Convidar')
    expect(await screen.findByText('https://localhost/convite/x')).toBeInTheDocument()
    expect(await screen.findByText('carla@exemplo.test')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ email: 'carla@exemplo.test', papel: 'admin' })
  })

  it('cancela um convite pendente', async () => {
    let convites: unknown[] = [conviteCarla]
    simularApi({
      'GET /api/eu': logado(admin),
      'GET /api/pessoas': { corpo: [] },
      'GET /api/convites': () => ({ corpo: convites }),
      [`DELETE /api/convites/${conviteCarla.id}`]: () => ((convites = []), { status: 204 }),
    })
    emRota('/gestao')
    await screen.findByRole('tab', { name: 'Convites' })
    abrirConvites()
    const item = (await screen.findByText('carla@exemplo.test')).closest('li')
    if (!item) throw new Error('item do convite não encontrado')
    fireEvent.click(within(item).getByRole('button', { name: 'Cancelar convite de carla@exemplo.test' }))
    expect(await screen.findByText('Nenhum convite pendente.')).toBeInTheDocument()
  })

  it('mostra o erro ao cancelar um convite que já não existe', async () => {
    simularApi({
      'GET /api/eu': logado(admin),
      'GET /api/pessoas': { corpo: [] },
      'GET /api/convites': { corpo: [conviteCarla] },
      [`DELETE /api/convites/${conviteCarla.id}`]: { status: 404, corpo: erro('sem_acesso', 'Você não tem acesso a esta página.') },
    })
    emRota('/gestao')
    await screen.findByRole('tab', { name: 'Convites' })
    abrirConvites()
    await screen.findByText('carla@exemplo.test')
    clicar('Cancelar convite de carla@exemplo.test')
    expect(await screen.findByRole('alert')).toHaveTextContent('Você não tem acesso a esta página.')
  })
})
