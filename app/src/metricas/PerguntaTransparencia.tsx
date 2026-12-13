// Pergunta de transparência (PRD seção 2): aparece ao autor quando o manuscrito chega a Publicado ou Recusado.
// Responder é opcional e uma vez só; a resposta vira contagem, sem ligação com a pessoa.
import { useState } from 'react'
import type { Manuscrito } from '@poc/compartilhado/manuscritos.ts'
import { PERGUNTA_TRANSPARENCIA } from '@poc/compartilhado/metricas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'

export function PerguntaTransparencia({ m }: { m: Pick<Manuscrito, 'id' | 'perguntarTransparencia'> }) {
  const [respondida, setRespondida] = useState(false)
  const [erro, setErro] = useState<string[] | null>(null)
  const responder = (resposta: 'sim' | 'nao') =>
    void pedir(semCorpo, 'POST', `/api/manuscritos/${encodeURIComponent(m.id)}/transparencia`, { resposta }).then(
      () => setRespondida(true),
      (e: unknown) => setErro(mensagemDeErro(e)),
    )
  if (!m.perguntarTransparencia) return null
  if (respondida) return <p role="status" className="rounded-lg border border-border p-3">Obrigado pela resposta.</p>
  return (
    <section aria-labelledby="titulo-transparencia" className="space-y-2 rounded-lg border border-border p-3">
      <h2 id="titulo-transparencia" className="font-medium">{PERGUNTA_TRANSPARENCIA}</h2>
      <p className="text-sm text-muted-foreground">Opcional. A resposta entra só na contagem da revista, sem o seu nome.</p>
      {erro && <ErroForm mensagens={erro} />}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => responder('sim')}>Sim</Button>
        <Button size="sm" variant="outline" onClick={() => responder('nao')}>Não</Button>
      </div>
    </section>
  )
}
