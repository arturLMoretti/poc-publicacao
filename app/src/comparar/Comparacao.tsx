// A comparação mostrada: no topo, as seções que mudaram; em cada seção, o texto novo sublinhado e o tirado
// riscado, marcados também por texto para quem não vê cor (RF-004). Seção reescrita aparece lado a lado.
import type { BlocoComparado, Parte } from './diferencas'
import { mudou } from './diferencas'

const ancora = (chave: string) => `secao-${chave}`

export function Comparacao({ blocos, de, para }: { blocos: BlocoComparado[]; de: number; para: number }) {
  const mudaram = blocos.filter(mudou)
  if (mudaram.length === 0) return <p role="status">Nenhuma diferença entre as versões.</p>
  return (
    <div className="space-y-4">
      <nav aria-label="Seções que mudaram" className="rounded-lg border border-border p-3 text-sm">
        <p className="font-medium">Mudaram {mudaram.length} de {blocos.length} partes do texto:</p>
        <ul className="list-disc pl-5">
          {mudaram.map((b) => (
            <li key={b.chave}><a href={`#${ancora(b.chave)}`} className="underline">{b.titulo}</a> · {SITUACOES.get(b.situacao)}</li>
          ))}
        </ul>
        <p className="mt-2 text-muted-foreground">Texto incluído na V{para} aparece <ins className="font-medium underline">sublinhado</ins>; texto tirado da V{de} aparece <del className="line-through">riscado</del>.</p>
      </nav>
      {blocos.map((b) => <BlocoMostrado key={b.chave} bloco={b} de={de} para={para} />)}
    </div>
  )
}

const SITUACOES = new Map<BlocoComparado['situacao'], string>([
  ['igual', 'sem mudanças'],
  ['alterada', 'alterada'],
  ['reescrita', 'seção reescrita'],
  ['nova', 'parte nova'],
  ['removida', 'parte tirada'],
])

function BlocoMostrado({ bloco: b, de, para }: { bloco: BlocoComparado; de: number; para: number }) {
  if (b.situacao === 'igual' && !b.antes) return null
  return (
    <section id={ancora(b.chave)} aria-labelledby={`${ancora(b.chave)}-titulo`} className="scroll-mt-4 space-y-1">
      <h2 id={`${ancora(b.chave)}-titulo`} className="font-medium">{b.titulo} <span className="text-sm font-normal text-muted-foreground">· {SITUACOES.get(b.situacao)}</span></h2>
      {b.situacao === 'igual' && <p className="whitespace-pre-line text-muted-foreground">{b.depois}</p>}
      {b.situacao === 'reescrita' ? <LadoALado bloco={b} de={de} para={para} /> : b.situacao !== 'igual' && <TextoMarcado partes={b.partes} />}
    </section>
  )
}

export function TextoMarcado({ partes }: { partes: Parte[] }) {
  return (
    <p className="whitespace-pre-line">
      {partes.map((p, i) => <Pedaco key={i} parte={p} />)}
    </p>
  )
}

function Pedaco({ parte: p }: { parte: Parte }) {
  if (p.tipo === 'inserido') return <ins className="bg-muted font-medium underline" aria-label={`incluído: ${p.texto}`}>{p.texto}</ins>
  if (p.tipo === 'removido') return <del className="text-muted-foreground line-through" aria-label={`tirado: ${p.texto}`}>{p.texto}</del>
  return <span>{p.texto}</span>
}

function LadoALado({ bloco: b, de, para }: { bloco: BlocoComparado; de: number; para: number }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-lg border border-border p-2">
        <h3 className="text-sm font-medium">Antes (V{de})</h3>
        <p className="whitespace-pre-line">{b.antes}</p>
      </div>
      <div className="rounded-lg border border-border p-2">
        <h3 className="text-sm font-medium">Depois (V{para})</h3>
        <p className="whitespace-pre-line">{b.depois}</p>
      </div>
    </div>
  )
}
