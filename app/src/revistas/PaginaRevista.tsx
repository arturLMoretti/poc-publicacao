// Página de uma revista (RF-034): dados, prazos e editores; para os editores dela, os revisores e autores convidados.
import { Link, useParams } from 'react-router'
import { caminhoDaRevista } from '@poc/compartilhado/publicacoes.ts'
import { revista as esquemaRevista, type Revista } from '@poc/compartilhado/revistas.ts'
import { buttonVariants } from '@/components/ui/button'
import { useSessao } from '@/conta/sessao'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { nomeLicenca, ROTULOS_PRAZO } from './campos'
import { MembrosDaRevista } from './MembrosDaRevista'

// Painel para os editores; métricas para os editores e o admin (matriz do TRD).
function LinksDaGestao({ revista }: { revista: Revista }) {
  const { eu } = useSessao()
  const base = `/r/${encodeURIComponent(revista.sigla)}`
  return (
    <>
      {revista.souEditor && <Link to={`${base}/painel`} className="block underline">Painel dos manuscritos</Link>}
      {(revista.souEditor || eu?.papel === 'admin') && <Link to={`${base}/metricas`} className="block underline">Métricas de uso</Link>}
    </>
  )
}

export function PaginaRevista() {
  const { sigla = '' } = useParams()
  const { itens: revista, erro } = useLista(esquemaRevista, `/api/revistas/${encodeURIComponent(sigla)}`)
  if (!revista) return <EstadoDaLista erro={erro} carregando />
  return (
    <section aria-labelledby="titulo-revista" className="space-y-6">
      <div>
        <h1 id="titulo-revista" className="text-xl font-semibold">{revista.nome}</h1>
        <p className="text-muted-foreground">{[revista.sigla, revista.area].filter(Boolean).join(' · ')}</p>
      </div>
      {revista.situacao === 'encerrada' && revista.encerradaEm && (
        <p className="rounded-lg border border-border p-3">Revista encerrada em {dataCurta(revista.encerradaEm)}. Não recebe submissões novas.</p>
      )}
      {revista.situacao === 'ativa' && (
        <Link to={`/r/${encodeURIComponent(revista.sigla)}/submeter`} className={buttonVariants()}>
          Submeter manuscrito
        </Link>
      )}
      <LinksDaGestao revista={revista} />
      <a href={caminhoDaRevista(revista.sigla)} className="block underline">Página pública da revista, aberta a qualquer pessoa</a>
      {revista.descricao && <p className="whitespace-pre-line">{revista.descricao}</p>}
      <Detalhes revista={revista} />
      {revista.souEditor && <MembrosDaRevista sigla={revista.sigla} />}
    </section>
  )
}

function Detalhes({ revista }: { revista: Revista }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted-foreground">Editores</dt>
      <dd>{revista.editores.map((e) => e.nome).join(', ')}</dd>
      <dt className="text-muted-foreground">Licença padrão</dt>
      <dd>{nomeLicenca(revista.licencaPadrao)}</dd>
      {ROTULOS_PRAZO.map(({ chave, rotulo }) => (
        <div key={chave} className="contents">
          <dt className="text-muted-foreground">{rotulo.replace(' (dias)', '')}</dt>
          {/* eslint-disable-next-line security/detect-object-injection -- chave vem da lista fixa ROTULOS_PRAZO */}
          <dd>{revista.prazos[chave]} dias</dd>
        </div>
      ))}
      <dt className="text-muted-foreground">Publicações</dt>
      <dd>{revista.publicacoes}</dd>
    </dl>
  )
}
