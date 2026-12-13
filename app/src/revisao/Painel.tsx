// Painel da revista para os editores (RF-016; FL-006): manuscritos por etapa, quantos em cada uma e há quanto
// tempo estão parados, com o selo de atraso. Rascunhos não entram.
import { Link, useParams } from 'react-router'
import type { Etapa } from '@poc/compartilhado/manuscritos.ts'
import { painel as esquemaPainel, type Painel as TipoPainel } from '@poc/compartilhado/revisao.ts'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { SeloAtraso } from '@/manuscritos/MeusManuscritos'
import { rotuloEtapa } from '@/manuscritos/textos'
import { ExportarMetadados } from '@/publicacao/ExportarMetadados'
import { textoParado } from './textos'

const COLUNAS: Etapa[] = ['submetido', 'triagem', 'em_revisao', 'decisao_editor', 'revisao_autor', 'aceito', 'recusado', 'publicado']

export function Painel() {
  const { sigla = '' } = useParams()
  const { itens: p, erro } = useLista(esquemaPainel, `/api/revistas/${encodeURIComponent(sigla)}/painel`)
  if (!p) return <EstadoDaLista erro={erro} carregando />
  return (
    <section aria-labelledby="titulo-painel" className="space-y-4">
      <div>
        <h1 id="titulo-painel" className="text-xl font-semibold">Painel · {p.revista.nome}</h1>
        <p className="flex gap-4 text-sm">
          <Link to={`/r/${encodeURIComponent(p.revista.sigla)}`} className="underline">Página da revista</Link>
          <Link to={`/r/${encodeURIComponent(p.revista.sigla)}/metricas`} className="underline">Métricas</Link>
        </p>
      </div>
      <ExportarMetadados sigla={p.revista.sigla} />
      {p.manuscritos.length === 0 ? (
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyTitle>Nenhum manuscrito na revista {p.revista.nome} ainda.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        COLUNAS.map((etapa) => <Coluna key={etapa} etapa={etapa} itens={p.manuscritos.filter((m) => m.etapa === etapa)} />)
      )}
    </section>
  )
}

function Coluna({ etapa, itens }: { etapa: Etapa; itens: TipoPainel['manuscritos'] }) {
  const id = `coluna-${etapa}`
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="font-medium">{rotuloEtapa(etapa)} ({itens.length})</h2>
      {itens.length === 0 && <p className="text-sm text-muted-foreground">Nada nesta etapa</p>}
      <ul className="divide-y divide-border">
        {itens.map((m) => (
          <li key={m.id} className="space-y-1 py-2">
            <Link to={`/m/${m.id}`} className="underline-offset-4 hover:underline">{m.titulo}</Link>
            <p className="text-sm text-muted-foreground">
              {textoParado(m.etapaDesde)}{m.souAutor ? ' · você é autor, outro editor cuida deste' : ''}
            </p>
            <SeloAtraso manuscrito={m} />
          </li>
        ))}
      </ul>
    </section>
  )
}
