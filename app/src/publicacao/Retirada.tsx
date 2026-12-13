// Pedido de retirada (RF-033; FL-005, FL-010). O autor pede com motivo; os coautores membros têm 15 dias para se
// manifestar; o editor da revista lê as manifestações e decide. Se aceito, o texto sai do ar e o registro fica.
import { useId, useState } from 'react'
import { caminhoDoRegistro, dataCurta } from '@poc/compartilhado/publicacoes.ts'
import { aguardandoCoautores, EXPLICACAO_RETIRADA, type EstadoRetirada, estadoRetirada, type PedidoRetirada } from '@poc/compartilhado/retirada.ts'
import { z } from 'zod'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { ErroForm } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { CampoLongo } from '@/revistas/campos'
import { ComPublicacao, Voltar } from './comum'

const nada = z.unknown()

export const SITUACOES: Record<PedidoRetirada['situacao'], string> = {
  aberto: 'Aguardando a manifestação dos coautores',
  pronto_para_decisao: 'Aguardando a decisão do editor',
  aceito: 'Aceito: o texto completo saiu do ar e o registro continua',
  recusado: 'Recusado',
}

export function Retirada() {
  return <ComPublicacao>{(m) => <Tela id={m.id} sufixo={m.registro} />}</ComPublicacao>
}

function Tela({ id, sufixo }: { id: string; sufixo: string }) {
  const { itens: e, erro, carregar } = useLista(estadoRetirada, `/api/publicacoes/${encodeURIComponent(sufixo)}/retirada`)
  if (!e) return <EstadoDaLista erro={erro} carregando />
  const recarregar = () => void carregar()
  return (
    <section aria-labelledby="titulo-retirada" className="space-y-4">
      <Voltar id={id} />
      <h1 id="titulo-retirada" className="text-xl font-semibold">Retirada de &apos;{e.titulo}&apos;</h1>
      <p className="text-sm text-muted-foreground">{EXPLICACAO_RETIRADA}</p>
      {e.pedido && <Pedido pedido={e.pedido} sufixo={sufixo} />}
      <Acoes e={e} recarregar={recarregar} />
    </section>
  )
}

function Acoes({ e, recarregar }: { e: EstadoRetirada; recarregar: () => void }) {
  const andamento = e.pedido?.situacao === 'aberto' || e.pedido?.situacao === 'pronto_para_decisao'
  if (e.papel === 'editor') return <Editor e={e} recarregar={recarregar} />
  return (
    <>
      {e.minhaManifestacao && <p className="rounded-lg border border-border p-3 text-sm">Sua manifestação: {e.minhaManifestacao}</p>}
      {e.possoManifestar && e.pedido && <Manifestar pedido={e.pedido} recarregar={recarregar} />}
      {!andamento && e.situacaoPublicacao !== 'retirada' && <PedirRetirada e={e} recarregar={recarregar} />}
    </>
  )
}

function Pedido({ pedido, sufixo }: { pedido: PedidoRetirada; sufixo: string }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-border p-3 text-sm">
      <dt className="text-muted-foreground">Situação</dt>
      <dd>{SITUACOES[pedido.situacao]}</dd>
      <dt className="text-muted-foreground">Pedido por</dt>
      <dd>{pedido.quemPediu}, em {dataCurta(pedido.pedidoEm)}</dd>
      <dt className="text-muted-foreground">Motivo</dt>
      <dd className="whitespace-pre-line">{pedido.motivo}</dd>
      <dt className="text-muted-foreground">Prazos</dt>
      <dd>Coautores até {dataCurta(pedido.prazoManifestacao)}; decisão até {dataCurta(pedido.prazoDecisao)}</dd>
      {pedido.motivoDecisao && <dt className="text-muted-foreground">Motivo da recusa</dt>}
      {pedido.motivoDecisao && <dd className="whitespace-pre-line">{pedido.motivoDecisao}</dd>}
      {pedido.situacao === 'aceito' && <dt className="text-muted-foreground">Página</dt>}
      {pedido.situacao === 'aceito' && <dd><a href={caminhoDoRegistro(sufixo)} className="underline">Ver a página do registro com o aviso</a></dd>}
    </dl>
  )
}

// Envia um pedido e recarrega a tela; o erro da API aparece no formulário.
function useEnvio(recarregar: () => void) {
  const [erro, setErro] = useState<string[] | null>(null)
  const [enviando, setEnviando] = useState(false)
  async function enviar(metodo: 'POST', caminho: string, corpo: object) {
    setEnviando(true)
    setErro(null)
    try {
      await pedir(nada, metodo, caminho, corpo)
      recarregar()
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setEnviando(false)
    }
  }
  return { erro, enviando, enviar }
}

function PedirRetirada({ e, recarregar }: { e: EstadoRetirada; recarregar: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [avisou, setAvisou] = useState(false)
  const caixa = useId()
  const { erro, enviando, enviar } = useEnvio(recarregar)
  const pedirAgora = () => void enviar('POST', `/api/publicacoes/${encodeURIComponent(e.sufixo)}/retirada`, { motivo, avisouCoautoresSemConta: avisou })
  return (
    <div className="space-y-3">
      <h2 className="font-medium">Pedir a retirada</h2>
      <CampoLongo label="Motivo do pedido" rows={4} value={motivo} onChange={(x) => setMotivo(x.target.value)} />
      <p className="text-sm text-muted-foreground">
        {e.coautoresMembros > 0 ? `${e.coautoresMembros} coautor(es) com conta serão avisados e poderão se manifestar.` : 'Nenhum coautor com conta para avisar: o pedido vai direto ao editor.'}
      </p>
      {e.coautoresSemConta > 0 && (
        <Field orientation="horizontal">
          <input id={caixa} type="checkbox" checked={avisou} onChange={(x) => setAvisou(x.target.checked)} className="size-4" />
          <FieldLabel htmlFor={caixa}>Avisei os {e.coautoresSemConta} coautor(es) que não têm conta na plataforma.</FieldLabel>
        </Field>
      )}
      {erro && <ErroForm mensagens={erro} />}
      <Button disabled={enviando} onClick={pedirAgora}>{enviando ? 'Enviando…' : 'Pedir a retirada'}</Button>
    </div>
  )
}

function Manifestar({ pedido, recarregar }: { pedido: PedidoRetirada; recarregar: () => void }) {
  const [texto, setTexto] = useState('')
  const { erro, enviando, enviar } = useEnvio(recarregar)
  return (
    <div className="space-y-3">
      <h2 className="font-medium">Sua manifestação</h2>
      <p className="text-sm text-muted-foreground">Só o editor lê. Você pode se manifestar uma vez, até {dataCurta(pedido.prazoManifestacao)}.</p>
      <CampoLongo label="Manifestação" rows={4} value={texto} onChange={(x) => setTexto(x.target.value)} />
      {erro && <ErroForm mensagens={erro} />}
      <Button disabled={enviando} onClick={() => void enviar('POST', `/api/retiradas/${pedido.id}/manifestacao`, { texto })}>
        {enviando ? 'Enviando…' : 'Enviar a manifestação'}
      </Button>
    </div>
  )
}

function Editor({ e, recarregar }: { e: EstadoRetirada; recarregar: () => void }) {
  if (!e.pedido) return <p>Nenhum pedido de retirada para esta publicação.</p>
  return (
    <>
      <div className="space-y-2">
        <h2 className="font-medium">Manifestações dos coautores</h2>
        {e.manifestacoes && e.manifestacoes.length > 0 ? (
          <ul className="space-y-2">
            {e.manifestacoes.map((m) => (
              <li key={`${m.nome}-${m.em}`} className="rounded-lg border border-border p-3 text-sm">
                <p className="text-muted-foreground">{m.nome}, em {dataCurta(m.em)}</p>
                <p className="whitespace-pre-line">{m.texto}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma manifestação.</p>
        )}
      </div>
      {e.pedido.situacao === 'aberto' && <p>{aguardandoCoautores(e.pedido.prazoManifestacao)}</p>}
      {e.pedido.situacao === 'pronto_para_decisao' && <Decidir pedido={e.pedido} titulo={e.titulo} recarregar={recarregar} />}
    </>
  )
}

function Decidir({ pedido, titulo, recarregar }: { pedido: PedidoRetirada; titulo: string; recarregar: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const { erro, enviando, enviar } = useEnvio(recarregar)
  const caminho = `/api/retiradas/${pedido.id}/decisao`
  return (
    <div className="space-y-3">
      <h2 className="font-medium">Decisão</h2>
      {confirmando ? (
        <div role="alertdialog" aria-labelledby="titulo-aceitar" className="space-y-3 rounded-lg border border-border p-3">
          <p id="titulo-aceitar">Aceitar a retirada de &apos;{titulo}&apos;? O texto completo sai do ar de vez; o registro e os metadados ficam com o aviso.</p>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={enviando} onClick={() => void enviar('POST', caminho, { decisao: 'aceitar' })}>Confirmar a retirada</Button>
            <Button variant="outline" disabled={enviando} onClick={() => setConfirmando(false)}>Voltar</Button>
          </div>
        </div>
      ) : (
        <Button variant="destructive" onClick={() => setConfirmando(true)}>Aceitar a retirada</Button>
      )}
      <CampoLongo label="Motivo da recusa" rows={3} value={motivo} onChange={(x) => setMotivo(x.target.value)} />
      <Button variant="outline" disabled={enviando} onClick={() => void enviar('POST', caminho, { decisao: 'recusar', motivo })}>Recusar o pedido</Button>
      {erro && <ErroForm mensagens={erro} />}
    </div>
  )
}
