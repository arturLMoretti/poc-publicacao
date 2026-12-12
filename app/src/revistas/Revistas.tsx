// Revistas que a pessoa pode ver (RF-034): todo membro vê as ativas; editores veem também as suas encerradas.
import { Link } from 'react-router'
import { z } from 'zod'
import { revista } from '@poc/compartilhado/revistas.ts'
import { EstadoDaLista, useLista } from '@/gestao/lista'

const listaRevistas = z.array(revista)

export function Revistas() {
  const { itens, erro } = useLista(listaRevistas, '/api/revistas')
  return (
    <section aria-labelledby="titulo-revistas" className="space-y-4">
      <h1 id="titulo-revistas" className="text-xl font-semibold">Revistas</h1>
      <EstadoDaLista erro={erro} carregando={!itens} />
      {itens?.length === 0 && <p className="text-muted-foreground">Ainda não há revistas.</p>}
      <ul className="divide-y divide-border">
        {itens?.map((r) => (
          <li key={r.id} className="py-3">
            <Link to={`/r/${r.sigla}`} className="font-medium underline-offset-4 hover:underline">
              {r.nome}
            </Link>
            <p className="text-sm text-muted-foreground">
              {[r.sigla, r.area, r.situacao === 'encerrada' ? 'encerrada' : null, r.souEditor ? 'você é editor' : null].filter(Boolean).join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
