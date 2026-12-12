// Peças das listas da Gestão: carregar com estados, mostrar um link gerado e a data de validade.
import { useCallback, useEffect, useState } from 'react'
import type { z } from 'zod'
import type { LinkGerado } from '@poc/compartilhado/contas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ErroForm } from '@/conta/Formulario'

export function useLista<T extends z.ZodType>(esquema: T, caminho: string) {
  const [itens, setItens] = useState<z.infer<T> | undefined>(undefined)
  const [erro, setErro] = useState<string[] | null>(null)
  // O estado só muda quando a resposta chega, nunca no meio do efeito.
  const carregar = useCallback(
    () =>
      pedir(esquema, 'GET', caminho).then(
        (lidos: z.infer<T>) => {
          setErro(null)
          setItens(lidos)
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [esquema, caminho],
  )
  useEffect(() => {
    void carregar()
  }, [carregar])
  return { itens, erro, carregar }
}

export function EstadoDaLista({ erro, carregando }: { erro: string[] | null; carregando: boolean }) {
  if (erro) return <ErroForm mensagens={erro} />
  if (carregando) return <Skeleton aria-label="Carregando" className="h-24" />
  return null
}

export const dataCurta = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })

// O link aparece uma vez só: sem e-mail na POC, o admin copia e manda para a pessoa (ADR-007).
export function LinkParaCopiar({ gerado, explicacao }: { gerado: LinkGerado; explicacao: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div role="status" className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-sm">{explicacao} Vale até {dataCurta(gerado.expiraEm)} e não aparece de novo.</p>
      <p className="font-mono text-sm break-all">{gerado.link}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={() => void navigator.clipboard?.writeText(gerado.link).then(() => setCopiado(true))}
      >
        {copiado ? 'Copiado' : 'Copiar link'}
      </Button>
    </div>
  )
}
