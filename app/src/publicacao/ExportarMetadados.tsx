// Exportar os metadados das publicações da revista para o depósito de DOI (RF-022): um JSON com uma linha por
// publicação, baixado no navegador do editor.
import { useState } from 'react'
import { z } from 'zod'
import { metadadosDeposito } from '@poc/compartilhado/publicacoes.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'

const lista = z.array(metadadosDeposito)

function baixar(nome: string, conteudo: string) {
  const endereco = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = endereco
  link.download = nome
  link.click()
  URL.revokeObjectURL(endereco)
}

export function ExportarMetadados({ sigla }: { sigla: string }) {
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string[] | null>(null)
  async function exportar() {
    setAviso(null)
    setErro(null)
    try {
      const metadados = await pedir(lista, 'GET', `/api/revistas/${encodeURIComponent(sigla)}/metadados`)
      if (metadados.length === 0) return setAviso('Ainda não há publicações para exportar.')
      baixar(`metadados-${sigla}.json`, `${JSON.stringify(metadados, null, 2)}\n`)
      setAviso(`${metadados.length} ${metadados.length === 1 ? 'publicação exportada' : 'publicações exportadas'}.`)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }
  return (
    <div className="space-y-2">
      <Button variant="outline" onClick={() => void exportar()}>Exportar metadados</Button>
      {aviso && <p role="status" className="text-sm">{aviso}</p>}
      {erro && <ErroForm mensagens={erro} />}
    </div>
  )
}
