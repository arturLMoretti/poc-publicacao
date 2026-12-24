// Pergunta antes de um passo que não volta atrás (FL-007, FL-008, FL-012): o texto do fluxo, confirmar ou voltar.
// Se o pedido falhar, mostra a falha do fluxo (quando há) e o motivo que a API mandou.
import { useId, useState } from 'react'
import { ErroDaApi, mensagemDeErro } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'

interface Props {
  pergunta: string
  botao: string
  aoConfirmar: () => Promise<void>
  aoVoltar?: () => void
  falha?: string
}

export function Confirmacao({ pergunta, botao, aoConfirmar, aoVoltar, falha }: Props) {
  const id = useId()
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string[] | null>(null)
  async function confirmar() {
    setEnviando(true)
    setErro(null)
    try {
      await aoConfirmar()
    } catch (e) {
      // Com falha do fluxo, só o motivo de um pedido recusado (4xx) acompanha; queda de rede ou 5xx fica só na falha.
      const motivo = e instanceof ErroDaApi && e.status < 500 ? mensagemDeErro(e) : []
      setErro(falha ? [falha, ...motivo] : mensagemDeErro(e))
      setEnviando(false)
    }
  }
  return (
    <div role="alertdialog" aria-labelledby={id} className="space-y-3 rounded-lg border border-border p-3">
      <p id={id}>{pergunta}</p>
      <div className="flex gap-2">
        <Button disabled={enviando} onClick={() => void confirmar()}>{botao}</Button>
        {aoVoltar && <Button variant="outline" disabled={enviando} onClick={aoVoltar}>Voltar</Button>}
      </div>
      {erro && <ErroForm mensagens={erro} />}
    </div>
  )
}
