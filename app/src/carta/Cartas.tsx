// Cartas de resposta enviadas (RF-027; FL-003, FL-013): cada rodada com o resumo das mudanças e a tabela
// Revisor · Ponto · Resposta · Mudança. Baixa em texto ou imprime (o navegador salva em PDF). O revisor só
// recebe da API os próprios pontos (AM-010).
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { cartaEnviada, type CartaEnviada } from '@poc/compartilhado/carta.ts'
import { manuscrito as esquemaManuscrito } from '@poc/compartilhado/manuscritos.ts'
import { Button } from '@/components/ui/button'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { dataDia } from '@/manuscritos/textos'
import { nomeSecao } from '@/revisao/textos'
import { cartaEmTexto, rotuloAcao, textoMudanca } from './textos'

const listaCartas = z.array(cartaEnviada)

export function Cartas() {
  const { id = '' } = useParams()
  const { itens: m, erro: em } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  const { itens: cartas, erro } = useLista(listaCartas, `/api/manuscritos/${encodeURIComponent(id)}/cartas`)
  if (!m || !cartas) return <EstadoDaLista erro={em ?? erro} carregando />
  return (
    <section aria-labelledby="titulo-cartas" className="space-y-4">
      <Link to={`/m/${id}`} className="text-sm underline print:hidden">Voltar ao manuscrito</Link>
      <h1 id="titulo-cartas" className="text-xl font-semibold">Cartas de resposta · {m.titulo}</h1>
      {cartas.length === 0 && <p role="status">Nenhuma carta de resposta enviada ainda.</p>}
      {cartas.map((c) => <CartaLida key={c.rodada} id={id} carta={c} titulo={m.titulo} />)}
    </section>
  )
}

function baixar(c: CartaEnviada, titulo: string) {
  const url = URL.createObjectURL(new Blob([cartaEmTexto(c, titulo)], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `carta-rodada-${c.rodada}.txt`
  a.click()
  URL.revokeObjectURL(url)
}

function CartaLida({ id, carta: c, titulo }: { id: string; carta: CartaEnviada; titulo: string }) {
  return (
    <article aria-label={`Carta da rodada ${c.rodada}`} className="space-y-3 rounded-lg border border-border p-3 print:border-0">
      <h2 className="font-medium">Rodada {c.rodada} · V{c.versaoAnterior} para V{c.versaoNova} · enviada em {dataDia(c.enviadaEm)}</h2>
      <section>
        <h3 className="text-sm font-medium">Resumo das mudanças</h3>
        <p className="whitespace-pre-line text-sm">{c.resumoMudancas}</p>
      </section>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr><th scope="col">Revisor</th><th scope="col">Ponto</th><th scope="col">Resposta</th><th scope="col">Mudança</th></tr>
          </thead>
          <tbody>
            {c.itens.map((i) => (
              <tr key={i.rotulo} className="border-t border-border align-top">
                <td>Revisor {i.numeroRevisor}</td>
                <td><p className="font-medium">{i.rotulo} · {nomeSecao(i.secao)}</p><p>{i.texto}</p></td>
                <td><p className="font-medium">{rotuloAcao(i.resposta?.acao)}</p>{i.resposta?.texto && <p className="whitespace-pre-line">{i.resposta.texto}</p>}</td>
                <td><Mudanca id={id} carta={c} item={i} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.avisosIgnorados.length > 0 && (
        <section>
          <h3 className="text-sm font-medium">Avisos no envio</h3>
          <ul className="list-disc pl-5 text-sm">{c.avisosIgnorados.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
      )}
      <div className="flex gap-2 print:hidden">
        <Button variant="outline" size="sm" onClick={() => baixar(c, titulo)}>Baixar em texto</Button>
        <Button variant="outline" size="sm" onClick={() => window.print()}>Imprimir ou salvar em PDF</Button>
      </div>
    </article>
  )
}

function Mudanca({ id, carta: c, item: i }: { id: string; carta: CartaEnviada; item: CartaEnviada['itens'][number] }) {
  const texto = textoMudanca(i)
  if (!texto || !i.resposta?.secao) return null
  const ver = `/m/${id}/comparar?de=${c.versaoAnterior}&para=${c.versaoNova}&secao=${encodeURIComponent(i.resposta.secao)}`
  return (
    <>
      <p>{texto}</p>
      <Link to={ver} className="underline print:hidden" aria-label={`Ver a mudança de ${i.rotulo} na comparação`}>Ver na comparação</Link>
    </>
  )
}
