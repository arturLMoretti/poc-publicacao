// Revisões (RF-009; FL-007, FL-008): convites para responder e pareceres em andamento da pessoa.
import { z } from 'zod'
import { Link } from 'react-router'
import { meuConvite, type MeuConvite } from '@poc/compartilhado/revisao.ts'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'

const lista = z.array(meuConvite)

function linha(c: MeuConvite) {
  if (c.situacao === 'pendente') return c.prazoAceiteEm ? `Responda até ${dataCurta(c.prazoAceiteEm)}` : 'Aguardando sua resposta'
  if (c.parecer === 'entregue') return 'Parecer entregue'
  const prazo = c.prazoParecerEm ? `, entrega até ${dataCurta(c.prazoParecerEm)}` : ''
  return `${c.parecer === 'rascunho' ? 'Parecer em rascunho' : 'Parecer não começado'}${prazo}`
}

export function MinhasRevisoes() {
  const { itens, erro } = useLista(lista, '/api/revisoes')
  return (
    <section aria-labelledby="titulo-revisoes" className="space-y-4">
      <h1 id="titulo-revisoes" className="text-xl font-semibold">Revisões</h1>
      {!itens && <EstadoDaLista erro={erro} carregando />}
      {itens?.length === 0 && (
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyTitle>Nenhum convite de revisão no momento.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      <ul className="divide-y divide-border">
        {itens?.map((c) => (
          <li key={c.id} className="space-y-1 py-3">
            <Link to={c.situacao === 'pendente' ? `/revisoes/${c.id}` : `/m/${c.manuscrito.id}/parecer`} className="font-medium underline-offset-4 hover:underline">
              {c.manuscrito.titulo}
            </Link>
            <p className="text-sm text-muted-foreground">{c.revista.nome}</p>
            <p className="text-sm">{linha(c)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
