// Novo manuscrito, passos 2 a 4 (FL-001). O rascunho é salvo na API a cada passo e no botão "Salvar rascunho";
// o envio salva, confere e cria a V1. Sem conexão, o rascunho fica neste aparelho e Enviar fica desabilitado.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { manuscrito as esquemaManuscrito, type Manuscrito } from '@poc/compartilhado/manuscritos.ts'
import { revista as esquemaRevista } from '@poc/compartilhado/revistas.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { ErroForm } from '@/conta/Formulario'
import { useConectado } from '@/estados'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { PassoConferir, PassoDados, PassoTexto, type FormRascunho } from './PassosRascunho'
import { esquecerManuscrito, manuscritoGuardado, usePessoa, useRascunhoNoAparelho } from './rascunhoManuscrito'

const PASSOS = ['Texto em seções', 'Dados de publicação', 'Conferir e enviar'] as const

function paraForm(m: Manuscrito): FormRascunho | null {
  return m.rascunho ? { ...m.rascunho, palavrasTexto: m.rascunho.palavrasChave.join(', ') } : null
}

const FALHA_NO_ENVIO = 'Não conseguimos enviar. Seu rascunho está guardado; tente de novo.'

// Erro de envio: a lista do que corrigir, ou a mensagem de falha com o rascunho guardado (FL-001).
function errosDoEnvio(e: unknown) {
  return e instanceof ErroDaApi && e.status < 500 ? mensagemDeErro(e) : [FALHA_NO_ENVIO]
}

export function EditarRascunho() {
  const { sigla = '', id = '' } = useParams()
  const { itens: manuscrito, erro } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  const { itens: revista } = useLista(esquemaRevista, `/api/revistas/${encodeURIComponent(sigla)}`)
  const pessoa = usePessoa()
  // O formulário parte do que ficou guardado neste aparelho sem conexão (o mais novo) ou do rascunho gravado na API e,
  // depois da primeira mudança, segue o que a pessoa escreve.
  const [editado, setForm] = useState<FormRascunho | null>(() => manuscritoGuardado(pessoa, id))
  const form = editado ?? (manuscrito ? paraForm(manuscrito) : null)
  const jaEnviado = !!manuscrito && manuscrito.etapa !== 'rascunho'
  // Enviado por outro aparelho: o que ficou guardado aqui não serve mais.
  useEffect(() => {
    if (jaEnviado) esquecerManuscrito(pessoa, id)
  }, [jaEnviado, pessoa, id])
  if (!manuscrito || !revista) return <EstadoDaLista erro={erro} carregando />
  if (manuscrito.etapa !== 'rascunho' || !form) {
    return (
      <p>
        Este manuscrito já foi enviado. <Link to={`/m/${manuscrito.id}`} className="underline">Abrir o manuscrito</Link>
      </p>
    )
  }
  return <Passos id={id} form={form} setForm={setForm} triagem={revista.prazos.triagem} nomeRevista={revista.nome} />
}

interface PropsPassos {
  id: string
  form: FormRascunho
  setForm: (f: FormRascunho) => void
  triagem: number
  nomeRevista: string
}

function Passos({ id, form, setForm, triagem, nomeRevista }: PropsPassos) {
  const navegar = useNavigate()
  const conectado = useConectado()
  const { noAparelho, salvar: salvarForm, mudouSemConexao, erroAoEnviarGuardado } = useRascunhoNoAparelho(id)
  const [passo, setPasso] = useState(0)
  const [ciente, setCiente] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [mensagens, setMensagens] = useState<string[]>([])
  const [salvo, setSalvo] = useState(false)
  const mudar = (mudanca: Partial<FormRascunho>) => {
    const novo = { ...form, ...mudanca }
    setSalvo(false)
    setForm(novo)
    mudouSemConexao(novo)
  }

  async function agir(trabalho: () => Promise<void>, erros: (e: unknown) => string[] = mensagemDeErro) {
    setOcupado(true)
    setMensagens([])
    try {
      await trabalho()
    } catch (e) {
      setMensagens(erros(e))
    } finally {
      setOcupado(false)
    }
  }
  const salvar = () => salvarForm(form)
  const irPara = (novo: number) => agir(async () => {
    await salvar()
    setPasso(novo)
  })
  const enviar = () => agir(async () => {
    // Se a rede caiu ao salvar, o rascunho ficou no aparelho e o envio não segue (FL-001: "Falha no envio").
    if (!(await salvar())) throw new Error(FALHA_NO_ENVIO)
    await pedir(esquemaManuscrito, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })
    await navegar(`/m/${id}`, { state: { aviso: `Manuscrito enviado. A triagem da revista ${nomeRevista} leva até ${triagem} dias.` } })
  }, errosDoEnvio)

  return (
    <section aria-labelledby="titulo-passo" className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Passo {passo + 2} de 4 · {nomeRevista}</p>
        <h1 id="titulo-passo" className="text-xl font-semibold">{PASSOS.at(passo)}</h1>
      </div>
      {passo === 0 && <PassoTexto form={form} mudar={mudar} />}
      {passo === 1 && <PassoDados form={form} mudar={mudar} />}
      {passo === 2 && <PassoConferir form={form} ciente={ciente} marcar={setCiente} />}
      {mensagens.length > 0 && <ErroForm mensagens={mensagens} />}
      {erroAoEnviarGuardado.length > 0 && <ErroForm mensagens={erroAoEnviarGuardado} />}
      {noAparelho && <p role="status" className="text-sm text-muted-foreground">Salvo neste aparelho. Enviamos quando a conexão voltar.</p>}
      {salvo && <p role="status" className="text-sm text-muted-foreground">Rascunho salvo.</p>}
      <Botoes
        passo={passo}
        ocupado={ocupado}
        conectado={conectado}
        podeEnviar={ciente}
        irPara={(n) => void irPara(n)}
        salvar={() => void agir(async () => {
          setSalvo(await salvar())
        })}
        enviar={() => void enviar()}
      />
    </section>
  )
}

interface PropsBotoes {
  passo: number
  ocupado: boolean
  conectado: boolean
  podeEnviar: boolean
  irPara: (passo: number) => void
  salvar: () => void
  enviar: () => void
}

// Voltar, salvar e seguir, também sem conexão (o rascunho fica no aparelho); no último passo, Enviar só com a
// confirmação marcada e com conexão (RF-002, FL-001).
function Botoes({ passo, ocupado, conectado, podeEnviar, irPara, salvar, enviar }: PropsBotoes) {
  const ultimo = passo === PASSOS.length - 1
  return (
    <div className="flex flex-wrap gap-2">
      {passo > 0 && <Button type="button" variant="outline" disabled={ocupado} onClick={() => irPara(passo - 1)}>Voltar</Button>}
      <Button type="button" variant="outline" disabled={ocupado} onClick={salvar}>Salvar rascunho</Button>
      {!ultimo && <Button type="button" disabled={ocupado} onClick={() => irPara(passo + 1)}>Continuar</Button>}
      {ultimo && (
        <Button type="button" disabled={ocupado || !podeEnviar || !conectado} onClick={enviar}>
          {ocupado && <Spinner data-icon="inline-start" />}
          {ocupado ? 'Enviando…' : 'Enviar'}
        </Button>
      )}
    </div>
  )
}
