// Aba Revistas da Gestão (só admin): criar, mudar dados e editores, encerrar e apagar (RF-034, FL-014), e o
// roteiro de revisão por seção (RF-026).
import { useState, type ReactNode } from 'react'
import { z } from 'zod'
import { pessoa, type Pessoa } from '@poc/compartilhado/contas.ts'
import { revista as esquemaRevista, type Revista } from '@poc/compartilhado/revistas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { EditoresDaRevista } from './EditoresDaRevista'
import { FormRevista } from './FormRevista'
import { RoteiroDaRevista } from './RoteiroDaRevista'

const listaRevistas = z.array(esquemaRevista)
const listaPessoas = z.array(pessoa)

type Modo = { tipo: 'nova' } | { tipo: 'dados' | 'editores' | 'roteiro'; revista: Revista } | null

export function GestaoRevistas() {
  const { itens, erro, carregar } = useLista(listaRevistas, '/api/revistas')
  const { itens: pessoas } = useLista(listaPessoas, '/api/pessoas')
  const [modo, setModo] = useState<Modo>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  async function pronto(texto: string) {
    setModo(null)
    setAviso(texto)
    await carregar()
  }
  function abrir(novo: Modo) {
    setAviso(null)
    setModo(novo)
  }

  return (
    <div className="space-y-6">
      {aviso && <p className="rounded-lg border border-border p-3">{aviso}</p>}
      {modo ? (
        <PainelDoModo modo={modo} pessoas={pessoas ?? []} aoVoltar={() => setModo(null)} aoSalvar={(texto) => void pronto(texto)} />
      ) : (
        <Button onClick={() => abrir({ tipo: 'nova' })}>Nova revista</Button>
      )}
      <EstadoDaLista erro={erro} carregando={!itens} />
      {itens?.length === 0 && <p className="text-muted-foreground">Nenhuma revista criada. Crie a primeira para receber submissões.</p>}
      <ul className="divide-y divide-border">
        {itens?.map((r) => (
          <ItemRevista key={r.id} revista={r} aoAbrir={(tipo) => abrir({ tipo, revista: r })} aoMudar={pronto} />
        ))}
      </ul>
    </div>
  )
}

function PainelDoModo(props: { modo: NonNullable<Modo>; pessoas: Pessoa[]; aoVoltar: () => void; aoSalvar: (texto: string) => void }) {
  const { modo, pessoas } = props
  const aoSalvar = () => props.aoSalvar('Revista salva.')
  let titulo = 'Nova revista'
  let conteudo: ReactNode = <FormRevista pessoas={pessoas} aoSalvar={aoSalvar} />
  if (modo.tipo === 'roteiro') {
    titulo = `Roteiro de revisão de ${modo.revista.nome}`
    conteudo = <RoteiroDaRevista revista={modo.revista} aoSalvar={() => props.aoSalvar('Roteiro salvo.')} />
  } else if (modo.tipo === 'dados') {
    titulo = `Dados de ${modo.revista.nome}`
    conteudo = <FormRevista revista={modo.revista} pessoas={pessoas} aoSalvar={aoSalvar} />
  } else if (modo.tipo === 'editores') {
    titulo = `Editores de ${modo.revista.nome}`
    conteudo = <EditoresDaRevista revista={modo.revista} pessoas={pessoas} aoSalvar={aoSalvar} />
  }
  return (
    <section aria-label={titulo} className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">{titulo}</h2>
        <Button size="sm" variant="ghost" onClick={props.aoVoltar}>
          Voltar
        </Button>
      </div>
      {conteudo}
    </section>
  )
}

type Acao = 'encerrar' | 'apagar'

const pergunta = (acao: Acao, nome: string) =>
  acao === 'apagar'
    ? `Apagar ${nome}? Esta ação não pode ser desfeita.`
    : `Encerrar ${nome}? Novas submissões param; manuscritos em andamento seguem até a decisão.`
const feito = (acao: Acao) => (acao === 'apagar' ? 'Revista apagada.' : 'Revista encerrada.')

function ItemRevista(props: { revista: Revista; aoAbrir: (tipo: 'dados' | 'editores' | 'roteiro') => void; aoMudar: (texto: string) => Promise<void> }) {
  const { revista: r } = props
  const [confirmando, setConfirmando] = useState<Acao | null>(null)
  const [erro, setErro] = useState<string[] | null>(null)

  async function confirmar(acao: Acao) {
    setErro(null)
    try {
      if (acao === 'apagar') await pedir(semCorpo, 'DELETE', `/api/revistas/${r.sigla}`)
      else await pedir(esquemaRevista, 'POST', `/api/revistas/${r.sigla}/encerrar`)
      await props.aoMudar(feito(acao))
    } catch (e) {
      setConfirmando(null)
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <li className="space-y-2 py-3">
      <div>
        <p className="font-medium">{r.nome} · {r.sigla}{r.situacao === 'encerrada' && ' · encerrada'}</p>
        <p className="text-sm text-muted-foreground">Editores: {r.editores.map((e) => e.nome).join(', ')}</p>
      </div>
      {confirmando ? (
        <Confirmacao pergunta={pergunta(confirmando, r.nome)} acao={confirmando} aoConfirmar={() => void confirmar(confirmando)} aoVoltar={() => setConfirmando(null)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => props.aoAbrir('dados')} aria-label={`Mudar dados de ${r.nome}`}>Dados</Button>
          <Button size="sm" variant="outline" onClick={() => props.aoAbrir('editores')} aria-label={`Mudar editores de ${r.nome}`}>Editores</Button>
          <Button size="sm" variant="outline" onClick={() => props.aoAbrir('roteiro')} aria-label={`Roteiro de revisão de ${r.nome}`}>Roteiro</Button>
          {r.situacao === 'ativa' && (
            <Button size="sm" variant="outline" onClick={() => setConfirmando('encerrar')} aria-label={`Encerrar ${r.nome}`}>Encerrar</Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setConfirmando('apagar')} aria-label={`Apagar ${r.nome}`}>Apagar</Button>
        </div>
      )}
      {erro && <ErroForm mensagens={erro} />}
    </li>
  )
}

function Confirmacao(props: { pergunta: string; acao: Acao; aoConfirmar: () => void; aoVoltar: () => void }) {
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p>{props.pergunta}</p>
      <div className="flex gap-2">
        <Button size="sm" variant={props.acao === 'apagar' ? 'destructive' : 'default'} onClick={props.aoConfirmar}>
          {props.acao === 'apagar' ? 'Sim, apagar' : 'Sim, encerrar'}
        </Button>
        <Button size="sm" variant="ghost" onClick={props.aoVoltar}>
          Voltar
        </Button>
      </div>
    </div>
  )
}
