// Retratação (RF-023; FL-010): o editor escreve o motivo e confirma. A página do registro continua no ar com o aviso
// e o motivo antes do texto, e os autores são avisados.
import { useState } from 'react'
import { confirmarRetratacao } from '@poc/compartilhado/correcao.ts'
import { publicacao as esquemaPublicacao } from '@poc/compartilhado/publicacoes.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { CampoLongo } from '@/revistas/campos'
import { ComPublicacao, useVoltarComAviso, Voltar } from './comum'

export const RETRATADA = 'Publicação retratada. A página do registro mostra o aviso e o motivo antes do texto.'

export function Retratar() {
  return <ComPublicacao>{(m) => <Formulario id={m.id} sufixo={m.registro} titulo={m.titulo} />}</ComPublicacao>
}

function Formulario({ id, sufixo, titulo }: { id: string; sufixo: string; titulo: string }) {
  const [motivo, setMotivo] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string[] | null>(null)
  const voltar = useVoltarComAviso(id)
  async function retratar() {
    setEnviando(true)
    setErro(null)
    try {
      await pedir(esquemaPublicacao, 'POST', `/api/publicacoes/${encodeURIComponent(sufixo)}/retratacao`, { motivo })
      voltar(RETRATADA)
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
      setConfirmando(false)
    }
  }
  return (
    <section aria-labelledby="titulo-retratar" className="space-y-4">
      <Voltar id={id} />
      <h1 id="titulo-retratar" className="text-xl font-semibold">Retratar a publicação</h1>
      <CampoLongo label="Motivo da retratação" rows={4} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <p className="text-sm text-muted-foreground">O motivo aparece na página do registro, com a data, antes do texto.</p>
      {erro && <ErroForm mensagens={erro} />}
      {confirmando ? (
        <div role="alertdialog" aria-labelledby="titulo-confirmar" className="space-y-3 rounded-lg border border-border p-3">
          <p id="titulo-confirmar">{confirmarRetratacao(titulo)}</p>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={enviando} onClick={() => void retratar()}>{enviando ? 'Retratando…' : 'Confirmar a retratação'}</Button>
            <Button variant="outline" disabled={enviando} onClick={() => setConfirmando(false)}>Voltar</Button>
          </div>
        </div>
      ) : (
        <Button variant="destructive" onClick={() => setConfirmando(true)}>Retratar</Button>
      )}
    </section>
  )
}
