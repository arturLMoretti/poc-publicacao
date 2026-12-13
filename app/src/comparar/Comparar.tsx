// Comparar versões (RF-004; FL-003, FL-013): escolhe duas versões do manuscrito e mostra o que mudou.
// O endereço guarda as versões e a seção (?de=1&para=2&secao=metodos), para a carta levar direto ao ponto.
import { useEffect, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { manuscrito as esquemaManuscrito, versao as esquemaVersao } from '@poc/compartilhado/manuscritos.ts'
import { Skeleton } from '@/components/ui/skeleton'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { Escolha } from '@/revistas/campos'
import { Comparacao } from './Comparacao'
import { blocosDaVersao } from './diferencas'
import { useComparacao } from './useComparacao'

const numero = (t: string | null, padrao: number) => (t && /^\d+$/.test(t) ? Number(t) : padrao)

export function Comparar() {
  const { id = '' } = useParams()
  const { itens: m, erro } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  if (!m) return <EstadoDaLista erro={erro} carregando />
  const versoes = m.versoes.map((v) => v.numero)
  return (
    <section aria-labelledby="titulo-comparar" className="space-y-4">
      <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <h1 id="titulo-comparar" className="text-xl font-semibold">Comparar versões · {m.titulo}</h1>
      {versoes.length < 2 ? <p role="status">Este manuscrito tem uma versão só. A comparação aparece quando houver uma nova versão.</p> : <Escolher id={id} versoes={versoes} />}
    </section>
  )
}

function Escolher({ id, versoes }: { id: string; versoes: number[] }) {
  const [busca, setBusca] = useSearchParams()
  const ultima = versoes[versoes.length - 1] ?? 1
  const para = numero(busca.get('para'), ultima)
  const de = numero(busca.get('de'), para - 1)
  const opcoes = versoes.map((n) => ({ valor: String(n), nome: `V${n}` }))
  const trocar = (campo: 'de' | 'para', valor: string) => setBusca((b) => {
    b.set(campo, valor)
    return b
  })
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Escolha label="Versão anterior" opcoes={opcoes} value={String(de)} onChange={(e) => trocar('de', e.target.value)} />
        <Escolha label="Versão nova" opcoes={opcoes} value={String(para)} onChange={(e) => trocar('para', e.target.value)} />
      </div>
      {de === para ? <p role="status">Escolha duas versões diferentes.</p> : <Resultado id={id} de={de} para={para} secao={busca.get('secao')} />}
    </div>
  )
}

function Resultado({ id, de, para, secao }: { id: string; de: number; para: number; secao: string | null }) {
  const base = `/api/manuscritos/${encodeURIComponent(id)}/versoes`
  const { itens: va, erro: ea } = useLista(esquemaVersao, `${base}/${de}`)
  const { itens: vn, erro: en } = useLista(esquemaVersao, `${base}/${para}`)
  const antes = useMemo(() => (va ? blocosDaVersao(va) : undefined), [va])
  const depois = useMemo(() => (vn ? blocosDaVersao(vn) : undefined), [vn])
  const blocos = useComparacao(antes, depois)
  // Com ?secao=, a página abre já na seção pedida.
  useEffect(() => {
    if (blocos && secao) document.getElementById(`secao-${secao}`)?.scrollIntoView?.()
  }, [blocos, secao])
  if (ea || en) return <EstadoDaLista erro={ea ?? en} carregando={false} />
  if (!blocos) return <Skeleton aria-label="Comparando as versões" className="h-24" />
  return <Comparacao blocos={blocos} de={de} para={para} />
}
