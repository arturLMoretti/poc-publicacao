// Tela inicial: as publicações de todas as revistas, da mais nova para a mais antiga (decisão D do plano; RF-018).
// Cada item abre a página pública do registro, montada no servidor, por isso o link é <a> e não do roteador.
import { useCallback, useEffect, useState } from 'react'
import { caminhoDoRegistro, dataPorExtenso, paginaPublicacoes, type PublicacaoResumo } from '@poc/compartilhado/publicacoes.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { EstadoDaLista } from '@/gestao/lista'

export function Inicio() {
  const [itens, setItens] = useState<PublicacaoResumo[] | null>(null)
  const [proxima, setProxima] = useState<number | null>(null)
  const [erro, setErro] = useState<string[] | null>(null)
  const carregar = useCallback(
    (pagina: number) =>
      pedir(paginaPublicacoes, 'GET', `/api/publicacoes?pagina=${pagina}`).then(
        (lida) => {
          setErro(null)
          setItens((antes) => (pagina === 1 ? lida.itens : [...(antes ?? []), ...lida.itens]))
          setProxima(lida.proxima)
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [],
  )
  useEffect(() => {
    void carregar(1)
  }, [carregar])
  return (
    <section aria-labelledby="titulo-inicio" className="space-y-4">
      <h1 id="titulo-inicio" className="text-xl font-semibold">Publicações</h1>
      {!itens && <EstadoDaLista erro={erro} carregando />}
      {itens?.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Ainda não há publicações</EmptyTitle>
            <EmptyDescription>Os artigos publicados pelas revistas aparecem aqui.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <ul className="divide-y divide-border">
        {itens?.map((p) => <ItemPublicacao key={p.sufixo} p={p} />)}
      </ul>
      {itens && erro && <EstadoDaLista erro={erro} carregando={false} />}
      {proxima && <Button variant="outline" onClick={() => void carregar(proxima)}>Carregar mais</Button>}
    </section>
  )
}

function ItemPublicacao({ p }: { p: PublicacaoResumo }) {
  return (
    <li className="space-y-1 py-3">
      <a href={caminhoDoRegistro(p.sufixo)} className="font-medium underline-offset-4 hover:underline">{p.titulo}</a>
      <p className="text-sm">{p.autores.map((a) => a.nome).join('; ')}</p>
      {p.resumoSimples && <p className="line-clamp-2 text-sm text-muted-foreground">{p.resumoSimples}</p>}
      <p className="text-sm text-muted-foreground">{p.revista.nome} · {p.registro} · {dataPorExtenso(p.publicadaEm)}</p>
    </li>
  )
}
