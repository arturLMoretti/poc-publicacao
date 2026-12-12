// Aba Pareceres (RF-012): decisões já tomadas, com a mensagem do editor e os pareceres numerados, sem nomes.
import { z } from 'zod'
import { rodadaDecidida } from '@poc/compartilhado/revisao.ts'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { ParecerLido } from './ParecerLido'
import { rotuloRecomendacao } from './textos'

const lista = z.array(rodadaDecidida)

export function Pareceres({ id }: { id: string }) {
  const { itens, erro } = useLista(lista, `/api/manuscritos/${id}/pareceres`)
  if (!itens) return <EstadoDaLista erro={erro} carregando />
  if (itens.length === 0) return <p className="text-muted-foreground">Os pareceres aparecem aqui depois da decisão do editor.</p>
  return (
    <div className="space-y-6">
      {itens.map((r) => (
        <section key={r.numero} aria-labelledby={`rodada-${r.numero}`} className="space-y-3">
          <h2 id={`rodada-${r.numero}`} className="font-medium">
            Rodada {r.numero} (V{r.versao}) · {rotuloRecomendacao(r.decisao)} · {dataCurta(r.decididaEm)}
          </h2>
          <p className="whitespace-pre-line">{r.mensagem}</p>
          {r.pareceres.map((p) => <ParecerLido key={p.numeroRevisor} parecer={p} />)}
        </section>
      ))}
    </div>
  )
}
