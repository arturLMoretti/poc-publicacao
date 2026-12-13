// Conferir a nova versão (RF-015; FL-013): o revisor da rodada anterior vê as seções que comentou, se mudaram, a
// resposta do autor a cada ponto seu e marca se foi atendido. Sem todas as marcas, a API não aceita a entrega.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { meuParecerConferido, textoFaltamMarcas, type Conferencia, type Marca } from '@poc/compartilhado/carta.ts'
import { versao as esquemaVersao } from '@poc/compartilhado/manuscritos.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { useLista } from '@/gestao/lista'
import { Comparacao } from '@/comparar/Comparacao'
import { blocosDaVersao } from '@/comparar/diferencas'
import { useComparacao } from '@/comparar/useComparacao'
import { Escolha } from '@/revistas/campos'
import { nomeSecao, rotuloTipo } from '@/revisao/textos'
import { opcoesMarca, rotuloAcao } from './textos'

type Props = { id: string; versao: number; conferencia: Conferencia; recarregar: () => Promise<void> }

export function Conferir({ id, versao, conferencia: c, recarregar }: Props) {
  const [ver, setVer] = useState(false)
  const faltam = c.pontos.filter((p) => !p.marca).length
  return (
    <section aria-labelledby="titulo-conferir" className="space-y-3 rounded-lg border border-border p-3">
      <h2 id="titulo-conferir" className="font-medium">Conferir a nova versão (V{versao})</h2>
      <p className="text-sm">Você revisou a V{c.versaoAnterior}. Veja a resposta do autor e marque se cada ponto seu foi atendido.</p>
      <SecoesComentadas conferencia={c} />
      <div className="flex flex-wrap gap-2">
        <Link to={`/m/${id}/comparar?de=${c.versaoAnterior}&para=${versao}`} className="text-sm underline">Comparar V{c.versaoAnterior} e V{versao}</Link>
        <Button size="sm" variant="outline" onClick={() => setVer(!ver)}>{ver ? 'Esconder as mudanças' : 'Mostrar as mudanças nas seções comentadas'}</Button>
      </div>
      {ver && <MudancasComentadas id={id} de={c.versaoAnterior} para={versao} chaves={c.secoes.map((s) => s.chave)} />}
      <ol className="space-y-3">
        {c.pontos.map((p) => <PontoParaConferir key={p.rotulo} id={id} ponto={p} recarregar={recarregar} />)}
      </ol>
      <p role="status" className="text-sm text-muted-foreground">{faltam > 0 ? textoFaltamMarcas(faltam) : 'Todos os seus pontos estão marcados.'}</p>
    </section>
  )
}

function SecoesComentadas({ conferencia: c }: { conferencia: Conferencia }) {
  if (!c.secoes.some((s) => s.mudou)) return <p role="status">O autor não alterou as seções que você comentou.</p>
  return (
    <ul aria-label="Seções que você comentou" className="text-sm">
      {c.secoes.map((s) => (
        <li key={s.chave} className={s.mudou ? 'font-medium' : 'text-muted-foreground'}>{s.titulo} · {s.mudou ? 'mudou' : 'sem mudança'}</li>
      ))}
    </ul>
  )
}

function MudancasComentadas({ id, de, para, chaves }: { id: string; de: number; para: number; chaves: string[] }) {
  const base = `/api/manuscritos/${encodeURIComponent(id)}/versoes`
  const { itens: va } = useLista(esquemaVersao, `${base}/${de}`)
  const { itens: vn } = useLista(esquemaVersao, `${base}/${para}`)
  const antes = useMemo(() => (va ? blocosDaVersao(va).filter((b) => chaves.includes(b.chave)) : undefined), [va, chaves])
  const depois = useMemo(() => (vn ? blocosDaVersao(vn).filter((b) => chaves.includes(b.chave)) : undefined), [vn, chaves])
  const blocos = useComparacao(antes, depois)
  if (!blocos) return <p className="text-sm text-muted-foreground">Comparando as versões…</p>
  return <Comparacao blocos={blocos} de={de} para={para} />
}

type PontoConferido = Conferencia['pontos'][number]

function PontoParaConferir({ id, ponto: p, recarregar }: { id: string; ponto: PontoConferido; recarregar: () => Promise<void> }) {
  const [erro, setErro] = useState<string[] | null>(null)
  const r = p.resposta
  const marcar = (marca: string) => {
    if (!marca) return
    setErro(null)
    void pedir(meuParecerConferido, 'PUT', `/api/manuscritos/${id}/parecer/atendimentos/${p.numero}`, { marca: marca as Marca })
      .then(recarregar)
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
  }
  return (
    <li className="space-y-1 text-sm">
      <p className="font-medium">{p.rotulo} · {rotuloTipo(p.tipo)} · {nomeSecao(p.secao)}</p>
      <p className="whitespace-pre-line">{p.texto}</p>
      {p.trechoMudou ? <p>Trecho alterado. Texto original: “{p.trecho}”</p> : <blockquote className="border-l-2 border-border pl-2 text-muted-foreground">“{p.trecho}”</blockquote>}
      <p><span className="font-medium">Resposta do autor: {rotuloAcao(r?.acao)}</span>{r?.texto ? `. ${r.texto}` : ''}</p>
      {r?.acao === 'alterei' && r.trecho && <p>Na nova versão: “{r.trecho}”</p>}
      <Escolha label={`Atendimento de ${p.rotulo}`} value={p.marca ?? ''} opcoes={opcoesMarca} onChange={(e) => marcar(e.target.value)} />
      {erro && <ErroForm mensagens={erro} />}
    </li>
  )
}
