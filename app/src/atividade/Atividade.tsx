// Atividade (RF-017; FL-002): os avisos da pessoa, os mais novos primeiro. Abrir um aviso o marca como lido.
// "Novo" aparece em texto, não só na cor (RNF-008).
import { useState } from 'react'
import { Link } from 'react-router'
import { type Aviso, listaAvisos } from '@poc/compartilhado/avisos.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { ErroForm } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { avisarQueLeu } from './naoLidos'

function marcar(corpo: { ids: string[] } | { todos: true }) {
  return pedir(semCorpo, 'POST', '/api/avisos/lidos', corpo).then(avisarQueLeu)
}

function LinhaDoAviso({ aviso }: { aviso: Aviso }) {
  const texto = <span className={aviso.lido ? '' : 'font-medium'}>{aviso.texto}</span>
  // Marcar como lido não segura a navegação: se falhar, o aviso só continua como novo.
  const abrir = () => void (aviso.lido ? undefined : marcar({ ids: [aviso.id] }).catch(() => undefined))
  return (
    <li className="space-y-1 py-3">
      {!aviso.lido && <p className="text-xs font-semibold uppercase text-primary">Novo</p>}
      {aviso.link ? (
        <Link to={aviso.link} onClick={abrir} className="underline-offset-4 hover:underline">
          {texto}
        </Link>
      ) : (
        <p>{texto}</p>
      )}
      <p className="text-sm text-muted-foreground">{dataCurta(aviso.criadoEm)}</p>
    </li>
  )
}

export function Atividade() {
  const { itens, erro, carregar } = useLista(listaAvisos, '/api/avisos')
  const [falha, setFalha] = useState<string[] | null>(null)
  const marcarTodos = () =>
    marcar({ todos: true }).then(
      () => {
        setFalha(null)
        return carregar()
      },
      (e: unknown) => setFalha(mensagemDeErro(e)),
    )
  return (
    <section aria-labelledby="titulo-atividade" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 id="titulo-atividade" className="text-xl font-semibold">
          Atividade
        </h1>
        {itens && itens.naoLidos > 0 && (
          <Button size="sm" variant="outline" onClick={() => void marcarTodos()}>
            Marcar todos como lidos
          </Button>
        )}
      </div>
      {falha && <ErroForm mensagens={falha} />}
      {!itens && <EstadoDaLista erro={erro} carregando />}
      {itens?.avisos.length === 0 && (
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyTitle>Nenhum aviso por enquanto.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      <ul className="divide-y divide-border">
        {itens?.avisos.map((a) => (
          <LinhaDoAviso key={a.id} aviso={a} />
        ))}
      </ul>
    </section>
  )
}
