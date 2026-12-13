// Peças das telas de correção, retratação e retirada (RF-023, RF-033): o manuscrito publicado e o retorno à página
// dele com o aviso do que aconteceu.
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { manuscrito as esquemaManuscrito, type Manuscrito } from '@poc/compartilhado/manuscritos.ts'
import { EstadoDaLista, useLista } from '@/gestao/lista'

export const NAO_PUBLICADO = 'Este manuscrito ainda não foi publicado.'

// Carrega o manuscrito da rota e só mostra o conteúdo depois de publicado.
export function ComPublicacao({ children }: { children: (m: Manuscrito & { registro: string }) => ReactNode }) {
  const { id = '' } = useParams()
  const { itens: m, erro } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  if (!m) return <EstadoDaLista erro={erro} carregando />
  if (!m.registro) {
    return (
      <section className="space-y-2">
        <p>{NAO_PUBLICADO}</p>
        <Voltar id={m.id} />
      </section>
    )
  }
  return children({ ...m, registro: m.registro })
}

export function Voltar({ id }: { id: string }) {
  return <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
}

// Volta à página do manuscrito com a mensagem do que foi feito.
export function useVoltarComAviso(id: string) {
  const navegar = useNavigate()
  return (aviso: string) => void navegar(`/m/${id}`, { state: { aviso } })
}
