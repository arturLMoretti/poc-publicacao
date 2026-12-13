// Publicar um manuscrito aceito (RF-018, RF-019; FL-009): o editor confere os metadados do depósito na versão
// aceita, vê o que falta e confirma. O registro é permanente, por isso a confirmação diz isso com todas as letras.
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { manuscrito as esquemaManuscrito, type Versao, versao as esquemaVersao } from '@poc/compartilhado/manuscritos.ts'
import { autoresSemOrcid, caminhoDoRegistro, faltasParaPublicar, mensagemFaltas, mensagemSemOrcid, publicacao, type Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { nomeLicenca } from '@/revistas/campos'

export const FALHOU = 'A publicação não foi concluída e nenhum registro foi emitido. Tente de novo.'

export function Publicar() {
  const { id = '' } = useParams()
  const { itens: m, erro } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  if (!m) return <EstadoDaLista erro={erro} carregando />
  if (m.etapa !== 'aceito') {
    return (
      <section className="space-y-2">
        <p>Só um manuscrito aceito pode ser publicado.</p>
        <Link to={`/m/${m.id}`} className="underline">Voltar ao manuscrito</Link>
      </section>
    )
  }
  return <Conferencia id={m.id} versao={m.versaoAtual} revista={m.revista.nome} />
}

function Conferencia({ id, versao, revista }: { id: string; versao: number; revista: string }) {
  const { itens: v, erro } = useLista(esquemaVersao, `/api/manuscritos/${encodeURIComponent(id)}/versoes/${versao}`)
  const [publicada, setPublicada] = useState<Publicacao | null>(null)
  if (publicada) return <Publicada id={id} p={publicada} />
  if (!v) return <EstadoDaLista erro={erro} carregando />
  const faltas = faltasParaPublicar(v)
  const semOrcid = mensagemSemOrcid(autoresSemOrcid(v))
  return (
    <section aria-labelledby="titulo-publicar" className="space-y-4">
      <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <h1 id="titulo-publicar" className="text-xl font-semibold">Publicar</h1>
      <p className="text-sm text-muted-foreground">Confira os dados da versão aceita (V{v.numero}). Eles vão para a página do registro e para o depósito de DOI.</p>
      <Metadados v={v} revista={revista} />
      {faltas.length > 0 && <ErroForm mensagens={[mensagemFaltas(faltas)]} />}
      {semOrcid && <p className="rounded-lg border border-border p-3 text-sm">{semOrcid}</p>}
      {faltas.length === 0 && <Confirmar id={id} titulo={v.titulo} aoPublicar={setPublicada} />}
    </section>
  )
}

function Metadados({ v, revista }: { v: Versao; revista: string }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      <dt className="text-muted-foreground">Título</dt>
      <dd>{v.titulo}</dd>
      <dt className="text-muted-foreground">Autores</dt>
      <dd>
        <ul>
          {v.autores.map((a) => (
            <li key={`${a.nome}-${a.afiliacao ?? ''}`}>{[a.nome, a.afiliacao ?? 'sem afiliação', a.orcid ? `ORCID ${a.orcid}` : 'sem ORCID'].join(' · ')}</li>
          ))}
        </ul>
      </dd>
      <dt className="text-muted-foreground">Resumo</dt>
      <dd className="whitespace-pre-line">{v.resumo ?? 'sem resumo'}</dd>
      <dt className="text-muted-foreground">Palavras-chave</dt>
      <dd>{v.palavrasChave.join(', ') || 'nenhuma'}</dd>
      <dt className="text-muted-foreground">Licença</dt>
      <dd>{nomeLicenca(v.licenca)}</dd>
      <dt className="text-muted-foreground">Revista</dt>
      <dd>{revista}</dd>
    </dl>
  )
}

function Confirmar({ id, titulo, aoPublicar }: { id: string; titulo: string; aoPublicar: (p: Publicacao) => void }) {
  const [aberto, setAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string[] | null>(null)
  async function publicar() {
    setEnviando(true)
    setErro(null)
    try {
      aoPublicar(await pedir(publicacao, 'POST', `/api/manuscritos/${encodeURIComponent(id)}/publicar`))
    } catch (e) {
      // Conflito ou campo faltando têm motivo próprio; qualquer outra falha só pede para tentar de novo.
      const detalhes = e instanceof ErroDaApi && (e.status === 400 || e.status === 409) ? mensagemDeErro(e) : []
      setErro([FALHOU, ...detalhes])
      setEnviando(false)
    }
  }
  if (!aberto) return <Button onClick={() => setAberto(true)}>Publicar</Button>
  return (
    <div role="alertdialog" aria-labelledby="titulo-confirmar" className="space-y-3 rounded-lg border border-border p-3">
      <p id="titulo-confirmar">Publicar &apos;{titulo}&apos;? O registro emitido é permanente: não pode ser apagado nem trocado de publicação.</p>
      <div className="flex gap-2">
        <Button disabled={enviando} onClick={() => void publicar()}>{enviando ? 'Publicando…' : 'Confirmar e publicar'}</Button>
        <Button variant="outline" disabled={enviando} onClick={() => setAberto(false)}>Voltar</Button>
      </div>
      {erro && <ErroForm mensagens={erro} />}
    </div>
  )
}

function Publicada({ id, p }: { id: string; p: Publicacao }) {
  return (
    <section className="space-y-3">
      <p role="status" className="rounded-lg border border-border p-3">Publicado. Registro: {p.registro}.</p>
      <a href={caminhoDoRegistro(p.sufixo)} className="block underline">Abrir a página pública do registro</a>
      <Link to={`/m/${id}`} className="block underline">Voltar ao manuscrito</Link>
    </section>
  )
}
