// Meus manuscritos (FL-002): rascunhos e enviados, com a etapa, desde quando e o prazo.
import { z } from 'zod'
import { Link } from 'react-router'
import { manuscritoResumo, type ManuscritoResumo } from '@poc/compartilhado/manuscritos.ts'
import { buttonVariants } from '@/components/ui/button'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { diasDeAtraso, linhaDaEtapa } from './textos'

const lista = z.array(manuscritoResumo)

// "Prazo vencido": selo com texto, não só cor (RNF-008).
export function SeloAtraso({ manuscrito }: { manuscrito: Pick<ManuscritoResumo, 'prazoEm' | 'etapa'> }) {
  const dias = diasDeAtraso(manuscrito)
  if (dias === null) return null
  return (
    <span className="rounded-md bg-destructive px-2 py-0.5 text-sm font-medium text-white">
      Atrasado há {dias} {dias === 1 ? 'dia' : 'dias'}
    </span>
  )
}

// O rascunho volta para os passos de submissão; o enviado abre a página do manuscrito.
export const caminhoDoManuscrito = (m: ManuscritoResumo) =>
  m.etapa === 'rascunho' ? `/r/${encodeURIComponent(m.revista.sigla)}/submeter/${m.id}` : `/m/${m.id}`

export function MeusManuscritos() {
  const { itens, erro } = useLista(lista, '/api/manuscritos')
  return (
    <section aria-labelledby="titulo-meus" className="space-y-4">
      <h1 id="titulo-meus" className="text-xl font-semibold">Meus manuscritos</h1>
      {!itens && <EstadoDaLista erro={erro} carregando />}
      {itens?.length === 0 && (
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyTitle>Você ainda não submeteu manuscritos. Escolha uma revista para começar.</EmptyTitle>
          </EmptyHeader>
          <Link to="/revistas" className={buttonVariants()}>
            Ver revistas
          </Link>
        </Empty>
      )}
      <ul className="divide-y divide-border">
        {itens?.map((m) => (
          <li key={m.id} className="space-y-1 py-3">
            <Link to={caminhoDoManuscrito(m)} className="font-medium underline-offset-4 hover:underline">
              {m.titulo}
            </Link>
            <p className="text-sm text-muted-foreground">{m.revista.nome}</p>
            <p className="text-sm">{linhaDaEtapa(m, true)}</p>
            <SeloAtraso manuscrito={m} />
          </li>
        ))}
      </ul>
    </section>
  )
}
