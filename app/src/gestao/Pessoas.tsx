// Pessoas: quem é membro, e o link de troca de senha que o admin gera quando alguém esquece (AM-004).
import { useState } from 'react'
import { z } from 'zod'
import { linkGerado, pessoa, type LinkGerado, type Pessoa } from '@poc/compartilhado/contas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { EstadoDaLista, LinkParaCopiar, useLista } from './lista'

const listaPessoas = z.array(pessoa)

export function Pessoas() {
  const { itens, erro } = useLista(listaPessoas, '/api/pessoas')
  return (
    <div className="space-y-3">
      <EstadoDaLista erro={erro} carregando={!itens} />
      <ul className="divide-y divide-border">
        {itens?.map((p) => (
          <ItemPessoa key={p.id} pessoa={p} />
        ))}
      </ul>
    </div>
  )
}

function ItemPessoa({ pessoa: p }: { pessoa: Pessoa }) {
  const [gerado, setGerado] = useState<LinkGerado | null>(null)
  const [erro, setErro] = useState<string[] | null>(null)

  async function gerar() {
    setErro(null)
    try {
      setGerado(await pedir(linkGerado, 'POST', `/api/pessoas/${p.id}/troca-senha`))
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{p.nome}</p>
          <p className="truncate text-sm text-muted-foreground">
            {p.email}
            {p.papel === 'admin' && ' · admin'}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void gerar()} aria-label={`Gerar link de troca de senha para ${p.nome}`}>
          Gerar link de troca de senha
        </Button>
      </div>
      {erro && <ErroForm mensagens={erro} />}
      {gerado && <LinkParaCopiar gerado={gerado} explicacao="Mande este link para a pessoa trocar a senha. Ela recebe um aviso no app." />}
    </li>
  )
}
