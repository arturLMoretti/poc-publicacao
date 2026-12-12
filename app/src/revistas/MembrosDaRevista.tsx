// Revisores e autores convidados da revista, cuidados pelos editores dela (RF-034, FL-014).
// Tirar um revisor cancela os convites dele ainda sem parecer entregue; a API avisa os editores no sino.
import { useState } from 'react'
import { z } from 'zod'
import { membroRevista, type MembroRevista } from '@poc/compartilhado/revistas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Campo, ErroForm, Formulario, texto } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { Escolha } from './campos'

const listaMembros = z.array(membroRevista)
const PAPEIS = [
  { valor: 'revisor', nome: 'Revisor' },
  { valor: 'autor', nome: 'Autor convidado' },
]
const nomePapel = (papel: MembroRevista['papel']) => (papel === 'revisor' ? 'revisor' : 'autor convidado')

export function MembrosDaRevista({ sigla }: { sigla: string }) {
  const caminho = `/api/revistas/${sigla}/membros`
  const { itens, erro, carregar } = useLista(listaMembros, caminho)
  return (
    <section aria-labelledby="titulo-membros" className="space-y-4">
      <h2 id="titulo-membros" className="font-medium">Revisores e autores convidados</h2>
      <Formulario
        botao="Adicionar"
        aoEnviar={async (dados) => {
          await pedir(listaMembros, 'POST', caminho, { email: texto(dados, 'email'), papel: texto(dados, 'papel') })
          await carregar()
        }}
      >
        <Campo required label="E-mail do membro" name="email" type="email" />
        <Escolha label="Papel na revista" name="papel" defaultValue="revisor" opcoes={PAPEIS} />
      </Formulario>
      <EstadoDaLista erro={erro} carregando={!itens} />
      {itens?.length === 0 && <p className="text-muted-foreground">Nenhum revisor ou autor convidado ainda.</p>}
      <ul className="divide-y divide-border">
        {itens?.map((m) => (
          <ItemMembro key={`${m.papel}-${m.usuarioId}`} membro={m} caminho={caminho} aoTirar={carregar} />
        ))}
      </ul>
    </section>
  )
}

function ItemMembro({ membro: m, caminho, aoTirar }: { membro: MembroRevista; caminho: string; aoTirar: () => Promise<void> }) {
  const [erro, setErro] = useState<string[] | null>(null)
  async function tirar() {
    setErro(null)
    try {
      await pedir(semCorpo, 'DELETE', `${caminho}/${m.papel}/${m.usuarioId}`)
      await aoTirar()
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }
  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate">{m.nome} · {nomePapel(m.papel)}</p>
          <p className="truncate text-sm text-muted-foreground">{m.email}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void tirar()} aria-label={`Tirar ${m.nome} como ${nomePapel(m.papel)}`}>
          Tirar
        </Button>
      </div>
      {erro && <ErroForm mensagens={erro} />}
    </li>
  )
}
