// Tela inicial: a lista das publicações de todas as revistas (decisão D do plano; RF-018 diz que a publicação aparece aqui).
// A lista chega com o lote 5; até lá a tela mostra o estado vazio.
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'

export function Inicio() {
  return (
    <section aria-labelledby="titulo-inicio">
      <h1 id="titulo-inicio" className="mb-4 text-xl font-semibold">
        Publicações
      </h1>
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Ainda não há publicações</EmptyTitle>
          <EmptyDescription>Os artigos publicados pelas revistas aparecem aqui.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </section>
  )
}
