// Convites: convidar por e-mail (o link aparece para o admin copiar), ver os pendentes e cancelar.
import { useState } from 'react'
import { z } from 'zod'
import { convite, linkGerado, type Convite, type LinkGerado } from '@poc/compartilhado/contas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Campo, ErroForm, Formulario, texto } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'
import { dataCurta, EstadoDaLista, LinkParaCopiar, useLista } from './lista'

const listaConvites = z.array(convite)

export function Convites() {
  const { itens, erro, carregar } = useLista(listaConvites, '/api/convites')
  const [gerado, setGerado] = useState<LinkGerado | null>(null)

  return (
    <div className="space-y-6">
      <Formulario
        botao="Convidar"
        aoEnviar={async (dados) => {
          setGerado(null)
          setGerado(await pedir(linkGerado, 'POST', '/api/convites', { email: texto(dados, 'email'), papel: texto(dados, 'papel') }))
          await carregar()
        }}
      >
        <Campo required label="E-mail da pessoa" name="email" type="email" />
        <Field>
          <FieldLabel htmlFor="papel-convite">Papel</FieldLabel>
          <select id="papel-convite" name="papel" defaultValue="membro" className="h-10 rounded-lg border border-input bg-transparent px-2">
            <option value="membro">Membro</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
      </Formulario>
      {gerado && <LinkParaCopiar gerado={gerado} explicacao="Mande este link para a pessoa criar a conta." />}
      <div className="space-y-2">
        <h2 className="font-medium">Convites pendentes</h2>
        <EstadoDaLista erro={erro} carregando={!itens} />
        {itens?.length === 0 && <p className="text-muted-foreground">Nenhum convite pendente.</p>}
        <ul className="divide-y divide-border">
          {itens?.map((c) => (
            <ItemConvite key={c.id} convite={c} aoCancelar={carregar} />
          ))}
        </ul>
      </div>
    </div>
  )
}

function ItemConvite({ convite: c, aoCancelar }: { convite: Convite; aoCancelar: () => Promise<void> }) {
  const [erro, setErro] = useState<string[] | null>(null)

  async function cancelar() {
    setErro(null)
    try {
      await pedir(semCorpo, 'DELETE', `/api/convites/${c.id}`)
      await aoCancelar()
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate">{c.email}{c.papel === 'admin' && ' · admin'}</p>
          <p className="text-sm text-muted-foreground">Vale até {dataCurta(c.expiraEm)}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void cancelar()} aria-label={`Cancelar convite de ${c.email}`}>
          Cancelar
        </Button>
      </div>
      {erro && <ErroForm mensagens={erro} />}
    </li>
  )
}
