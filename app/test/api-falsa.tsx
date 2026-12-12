// API falsa para os testes das telas: cada rota "MÉTODO /caminho" devolve status e corpo, e os pedidos ficam guardados.
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import type { Eu } from '@poc/compartilhado/contas.ts'
import { Rotas } from '@/rotas'

type Resposta = { status?: number; corpo?: unknown }
type Rota = Resposta | ((corpo: unknown) => Resposta)

export interface Pedido {
  metodo: string
  caminho: string
  corpo: unknown
}

export function simularApi(rotas: Record<string, Rota>) {
  const pedidos: Pedido[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (caminho: string, opcoes: RequestInit = {}) => {
      const metodo = opcoes.method ?? 'GET'
      const corpo: unknown = opcoes.body ? JSON.parse(String(opcoes.body)) : undefined
      pedidos.push({ metodo, caminho, corpo })
      const rota = rotas[`${metodo} ${caminho}`]
      const { status = 200, corpo: resposta = null } = typeof rota === 'function' ? rota(corpo) : (rota ?? { status: 404, corpo: erro('sem_acesso', 'Você não tem acesso a esta página.') })
      return new Response(status === 204 ? null : JSON.stringify(resposta), { status, headers: { 'content-type': 'application/json' } })
    }),
  )
  return pedidos
}

export const erro = (codigo: string, mensagem: string, campos?: { campo: string; mensagem: string }[]) => ({ codigo, mensagem, campos })

export const membro: Eu = {
  id: '00000000-0000-4000-8000-000000000001',
  nome: 'Ana Pesquisadora',
  email: 'ana@exemplo.test',
  papel: 'membro',
  segundoFatorAtivo: false,
  precisaSegundoFator: false,
}
export const admin: Eu = { ...membro, id: '00000000-0000-4000-8000-000000000002', nome: 'Bia Admin', email: 'bia@exemplo.test', papel: 'admin', segundoFatorAtivo: true, precisaSegundoFator: true }

export const logado = (eu: Eu): Rota => ({ corpo: eu })
export const semSessao: Resposta = { status: 401, corpo: erro('nao_autenticado', 'Entre para continuar.') }

export function emRota(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Rotas />
    </MemoryRouter>,
  )
}

export const preencher = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
export const clicar = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }))

// Revista ativa de exemplo, com Ana como editora.
export const revistaRq = {
  id: '00000000-0000-4000-8000-0000000000a1',
  sigla: 'RQ',
  nome: 'Revista de Química Fictícia',
  descricao: 'Sobre a revista.',
  area: 'Química',
  licencaPadrao: 'CC-BY-4.0',
  prazos: { triagem: 7, aceite: 5, parecer: 21, respostaAutor: 30 },
  situacao: 'ativa',
  encerradaEm: null,
  editores: [{ id: membro.id, nome: membro.nome }],
  publicacoes: 0,
  manuscritosEmAndamento: 0,
  souEditor: false,
}
