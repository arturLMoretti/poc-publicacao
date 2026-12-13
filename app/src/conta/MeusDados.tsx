// Meus dados (RF-029, RF-030; FL-017): o que a plataforma guarda de mim numa tela, com o perfil para corrigir, o pedido
// de correção da autoria numa publicação, a exportação e o caminho para excluir a conta.
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'
import { MENSAGEM_SEM_AUTORIAS, meusDados, type Autoria, type MeusDados as Dados } from '@poc/compartilhado/meus-dados.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button, buttonVariants } from '@/components/ui/button'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { dataDia, rotuloEtapa } from '@/manuscritos/textos'
import { CampoLongo } from '@/revistas/campos'
import { ExportarMeusDados } from './ExportarMeusDados'
import { Campo, ErroForm, Formulario, texto } from './Formulario'
import { semCorpo, useSessao } from './sessao'

const comMensagem = z.object({ mensagem: z.string() })
const RECOMENDACOES = new Map([['aceitar', 'aceitar'], ['revisao_menor', 'revisão menor'], ['revisao_maior', 'revisão maior'], ['recusar', 'recusar']])
const CONVITES = new Map([['pendente', 'convite em aberto'], ['aceito', 'aceito'], ['recusado', 'recusado'], ['cancelado', 'cancelado']])

export function MeusDados() {
  const { itens: d, erro, carregar } = useLista(meusDados, '/api/eu/dados')
  if (!d) return <EstadoDaLista erro={erro} carregando />
  const vazio = d.autorias.length === 0 && d.revisoes.length === 0
  return (
    <section aria-labelledby="titulo-meus-dados" className="space-y-8">
      <div className="space-y-1">
        <h1 id="titulo-meus-dados" className="text-xl font-semibold">Meus dados</h1>
        <p className="text-sm text-muted-foreground">Tudo o que a plataforma guarda de você. Só você vê esta página.</p>
      </div>
      <Perfil d={d} aoSalvar={carregar} />
      {d.editorDe.length > 0 && (
        <Bloco titulo="Revistas que você edita">
          {d.editorDe.map((r) => <li key={r.sigla}>{r.sigla} · {r.nome}</li>)}
        </Bloco>
      )}
      {vazio ? <p>{MENSAGEM_SEM_AUTORIAS}</p> : <Listas d={d} />}
      <ExportarMeusDados />
      <div className="space-y-2">
        <h2 className="font-medium">Excluir minha conta</h2>
        <Link to="/meus-dados/excluir" className={buttonVariants({ variant: 'outline' })}>Excluir minha conta</Link>
      </div>
    </section>
  )
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h2 className="font-medium">{titulo}</h2>
      <ul className="space-y-2">{children}</ul>
    </div>
  )
}

function Perfil({ d, aoSalvar }: { d: Dados; aoSalvar: () => Promise<void> }) {
  const { recarregar } = useSessao()
  const [salvo, setSalvo] = useState(false)
  return (
    <div className="space-y-2">
      <h2 className="font-medium">Perfil</h2>
      <p className="text-sm text-muted-foreground">{d.perfil.email} · conta criada em {dataDia(d.perfil.criadaEm)}</p>
      <p className="text-sm text-muted-foreground">A autoria dos manuscritos ainda não publicados acompanha o perfil. Nas publicações, peça a correção ao editor.</p>
      {salvo && <p role="status">Dados corrigidos.</p>}
      <Formulario
        botao="Salvar"
        aoEnviar={async (dados) => {
          setSalvo(false)
          await pedir(semCorpo, 'PATCH', '/api/eu', { nome: texto(dados, 'nome'), afiliacao: texto(dados, 'afiliacao'), orcid: texto(dados, 'orcid') })
          await Promise.all([aoSalvar(), recarregar()])
          setSalvo(true)
        }}
      >
        <Campo required label="Nome" name="nome" defaultValue={d.perfil.nome} autoComplete="name" />
        <Campo label="Afiliação" name="afiliacao" defaultValue={d.perfil.afiliacao ?? ''} />
        <Campo label="ORCID" name="orcid" defaultValue={d.perfil.orcid ?? ''} descricao="Como 0000-0002-1825-0097." />
      </Formulario>
    </div>
  )
}

function Listas({ d }: { d: Dados }) {
  return (
    <>
      <Bloco titulo={`Autorias (${d.autorias.length})`}>
        {d.autorias.map((a) => <LinhaAutoria key={a.manuscritoId} a={a} />)}
      </Bloco>
      <Bloco titulo={`Revisões feitas (${d.revisoes.length})`}>
        {d.revisoes.map((r, i) => (
          <li key={`${r.titulo}-${r.rodada}-${i}`}>
            {r.titulo} · {r.revista.sigla} · rodada {r.rodada} · {CONVITES.get(r.situacao)}
            {r.parecerEntregueEm && ` · parecer entregue em ${dataDia(r.parecerEntregueEm)}`}
            {r.recomendacao && ` · ${RECOMENDACOES.get(r.recomendacao) ?? r.recomendacao}`}
          </li>
        ))}
      </Bloco>
      <Bloco titulo={`Declarações de conflito (${d.declaracoes.length})`}>
        {d.declaracoes.map((c, i) => (
          <li key={`${c.titulo}-${i}`}>
            {c.titulo} · {c.revista.sigla} · {dataDia(c.declaradaEm)} · {c.temConflito ? `com conflito: ${c.descricao ?? ''}` : 'sem conflito'}
          </li>
        ))}
      </Bloco>
    </>
  )
}

const publicadaAtiva = (a: Autoria) => a.registro !== null && a.situacaoPublicacao !== 'retirada'

function LinhaAutoria({ a }: { a: Autoria }) {
  const [pedindo, setPedindo] = useState(false)
  return (
    <li className="space-y-1">
      <p>
        <Link to={`/m/${a.manuscritoId}`} className="underline">{a.titulo}</Link> · {a.revista.sigla} · {rotuloEtapa(a.etapa)}
        {a.registro && ` · REQ/${a.registro}`}
      </p>
      {a.comoAutor && <p className="text-sm text-muted-foreground">Como autor: {[a.comoAutor.nome, a.comoAutor.afiliacao, a.comoAutor.orcid].filter(Boolean).join(' · ')}</p>}
      {publicadaAtiva(a) && !pedindo && <Button size="sm" variant="outline" onClick={() => setPedindo(true)}>Pedir correção da autoria</Button>}
      {pedindo && a.registro && <PedirCorrecao registro={a.registro} />}
    </li>
  )
}

function PedirCorrecao({ registro }: { registro: string }) {
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState<string[] | null>(null)
  const [enviado, setEnviado] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  if (enviado) return <p role="status">{enviado}</p>
  async function enviar() {
    setEnviando(true)
    setErro(null)
    try {
      const r = await pedir(comMensagem, 'POST', '/api/eu/correcao-autoria', { registro, descricao })
      setEnviado(r.mensagem)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setEnviando(false)
    }
  }
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <CampoLongo label="O que precisa mudar na autoria" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      {erro && <ErroForm mensagens={erro} />}
      <Button size="sm" disabled={enviando} onClick={() => void enviar()}>{enviando ? 'Enviando…' : 'Enviar ao editor'}</Button>
    </div>
  )
}
