// Métricas da revista (ADR-008; PRD seção 2): as metas da POC e as contagens de uso nos últimos 90 dias.
// Só contagens: nada aqui diz quem fez o quê. Vê o editor da revista e o admin (matriz do TRD).
import { Link, useParams } from 'react-router'
import { painelMetricas, percentual, type PainelMetricas } from '@poc/compartilhado/metricas.ts'
import { EstadoDaLista, useLista } from '@/gestao/lista'

type Meta = { nome: string; valor: string; meta: string; atingida: boolean | null }

const dia = (iso: string) => iso.split('-').reverse().join('/')
const emPercentual = (p: number | null) => (p === null ? 'sem dados ainda' : `${p}%`)
const peloMenos = (p: number | null, alvo: number) => (p === null ? null : p >= alvo)

export function metasDo(p: PainelMetricas): Meta[] {
  const transparencia = percentual(p.transparencia.sim, p.transparencia.sim + p.transparencia.nao)
  const noPrazo = percentual(p.pareceres.noPrazo, p.pareceres.noPrazo + p.pareceres.atrasados)
  const ligados = percentual(p.cartas.comPontoLigado, p.cartas.enviadas)
  const simples = percentual(p.publicacoes.comResumoSimples, p.publicacoes.emitidas)
  const compartilhadas = percentual(p.publicacoes.compartilhadas, p.publicacoes.emitidas)
  return [
    { nome: 'Manuscritos publicados', valor: String(p.publicacoes.emitidas), meta: 'pelo menos 3 em 90 dias', atingida: p.publicacoes.emitidas >= 3 },
    { nome: 'Autores que souberam em que pé estava o artigo', valor: emPercentual(transparencia), meta: 'pelo menos 80%', atingida: peloMenos(transparencia, 80) },
    {
      nome: 'Cartas enviadas com ponto de revisor sem resposta',
      valor: `${p.cartas.comPontoSemResposta} de ${p.cartas.enviadas}`,
      meta: 'nenhuma',
      atingida: p.cartas.enviadas === 0 ? null : p.cartas.comPontoSemResposta === 0,
    },
    { nome: 'Pareceres entregues no prazo', valor: emPercentual(noPrazo), meta: 'pelo menos 70%', atingida: peloMenos(noPrazo, 70) },
    { nome: 'Reenvios com ao menos um ponto ligado a uma mudança', valor: emPercentual(ligados), meta: 'pelo menos 80%', atingida: peloMenos(ligados, 80) },
    { nome: 'Publicações com resumo em linguagem simples', valor: emPercentual(simples), meta: '100%', atingida: peloMenos(simples, 100) },
    { nome: 'Publicações compartilhadas ao menos uma vez', valor: emPercentual(compartilhadas), meta: 'pelo menos 50%', atingida: peloMenos(compartilhadas, 50) },
  ]
}

function usoDo(p: PainelMetricas): [string, number][] {
  return [
    ['Manuscritos submetidos', p.submetidos],
    ['Convites de revisão aceitos', p.convites.aceitos],
    ['Convites de revisão recusados', p.convites.recusados],
    ['Aberturas da página do registro, entrando direto', p.aberturas.direto],
    ['Aberturas vindas de buscadores', p.aberturas.buscador],
    ['Aberturas vindas de redes sociais', p.aberturas.rede_social],
    ['Aberturas vindas de outros sites', p.aberturas.outro],
    ['Citações copiadas', p.citacoes.copiadas],
    ['Referências baixadas (BibTeX ou RIS)', p.citacoes.baixadas],
    ['Pedidos de retirada', p.retiradas.pedidas],
  ]
}

const situacao = (atingida: boolean | null) => (atingida === null ? 'Sem dados ainda' : atingida ? 'Meta atingida' : 'Abaixo da meta')

export function Metricas() {
  const { sigla = '' } = useParams()
  const { itens: p, erro } = useLista(painelMetricas, `/api/revistas/${encodeURIComponent(sigla)}/metricas`)
  if (!p) return <EstadoDaLista erro={erro} carregando />
  return (
    <section aria-labelledby="titulo-metricas" className="space-y-6">
      <div className="space-y-1">
        <h1 id="titulo-metricas" className="text-xl font-semibold">Métricas · {sigla.toUpperCase()}</h1>
        <p className="text-sm text-muted-foreground">
          De {dia(p.desde)} a {dia(p.ate)}. Só contagens por dia, sem cookie e sem nada de quem usou.
        </p>
        <Link to={`/r/${encodeURIComponent(sigla)}`} className="text-sm underline">Página da revista</Link>
      </div>
      <section aria-labelledby="titulo-metas" className="space-y-2">
        <h2 id="titulo-metas" className="font-medium">Metas da POC</h2>
        <ul className="divide-y divide-border">
          {metasDo(p).map((m) => (
            <li key={m.nome} className="space-y-0.5 py-2">
              <p>{m.nome}: <strong>{m.valor}</strong></p>
              <p className="text-sm text-muted-foreground">Meta: {m.meta}. {situacao(m.atingida)}.</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="titulo-uso" className="space-y-2">
        <h2 id="titulo-uso" className="font-medium">Uso</h2>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          {usoDo(p).map(([nome, valor]) => (
            <div key={nome} className="contents">
              <dt>{nome}</dt>
              <dd className="text-right tabular-nums">{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
    </section>
  )
}
