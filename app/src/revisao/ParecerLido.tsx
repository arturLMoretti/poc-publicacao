// Um parecer entregue, só leitura: recomendação, campos e pontos com o trecho. A nota ao editor só vem para o editor.
// Na segunda rodada em diante, mostra também como o revisor marcou o atendimento dos pontos dele (RF-015).
import type { ParecerLiberado, Ponto } from '@poc/compartilhado/revisao.ts'
import { rotuloMarca } from '@/carta/textos'
import { nomeSecao, rotuloRecomendacao, rotuloTipo } from './textos'

const CAMPOS = [
  ['resumoTrabalho', 'Resumo do trabalho'],
  ['pontosMaiores', 'Pontos maiores'],
  ['pontosMenores', 'Pontos menores'],
  ['pontosFortes', 'Pontos fortes'],
] as const

export function ParecerLido({ parecer, nota }: { parecer: ParecerLiberado; nota?: string | null }) {
  return (
    <article aria-label={`Parecer do Revisor ${parecer.numeroRevisor}`} className="space-y-2 rounded-lg border border-border p-3">
      <h3 className="font-medium">Revisor {parecer.numeroRevisor} · {rotuloRecomendacao(parecer.recomendacao)}</h3>
      {CAMPOS.map(([campo, titulo]) => {
        // eslint-disable-next-line security/detect-object-injection -- campo vem da lista fixa CAMPOS
        const valor = parecer[campo]
        return valor ? (
          <section key={campo}>
            <h4 className="text-sm font-medium">{titulo}</h4>
            <p className="whitespace-pre-line text-sm">{valor}</p>
          </section>
        ) : null
      })}
      {nota && (
        <section className="rounded-md bg-muted p-2">
          <h4 className="text-sm font-medium">Nota confidencial ao editor (o autor não vê)</h4>
          <p className="whitespace-pre-line text-sm">{nota}</p>
        </section>
      )}
      <ListaPontos pontos={parecer.pontos} />
      {parecer.atendimentos.length > 0 && (
        <section>
          <h4 className="text-sm font-medium">Atendimento dos pontos da rodada anterior</h4>
          <ul className="text-sm">
            {parecer.atendimentos.map((a) => <li key={a.rotulo}>{a.rotulo} · {rotuloMarca(a.marca)}</li>)}
          </ul>
        </section>
      )}
    </article>
  )
}

export function ListaPontos({ pontos, acao }: { pontos: Ponto[]; acao?: (p: Ponto) => React.ReactNode }) {
  if (pontos.length === 0) return null
  return (
    <ol className="space-y-2">
      {pontos.map((p) => (
        <li key={p.rotulo} className="text-sm">
          <p className="font-medium">{p.rotulo} · {rotuloTipo(p.tipo)} · {nomeSecao(p.secao)}</p>
          <blockquote className="border-l-2 border-border pl-2 text-muted-foreground">“{p.trecho}”</blockquote>
          <p className="whitespace-pre-line">{p.texto}</p>
          {acao?.(p)}
        </li>
      ))}
    </ol>
  )
}
