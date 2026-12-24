// Estados comuns a todas as telas (docs/02-fluxos.md, "Estados comuns a todas as telas").
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { mensagensErro } from '@poc/compartilhado/erros.ts'

// "Sem permissão ou inexistente": a mesma tela para os dois casos, para não revelar que algo existe.
export function SemAcesso() {
  return (
    <Empty className="py-16">
      <EmptyHeader>
        <EmptyTitle>{mensagensErro.sem_acesso}</EmptyTitle>
      </EmptyHeader>
      {/* Link com a aparência de botão: leitores de tela anunciam um link, que é o que ele faz. */}
      <Link to="/" className={buttonVariants()}>
        Voltar ao início
      </Link>
    </Empty>
  )
}

// "Erro inesperado": mensagem com nova tentativa.
export function ErroInesperado({ onTentarDeNovo }: { onTentarDeNovo: () => void }) {
  return (
    <Empty role="alert" className="py-16">
      <EmptyHeader>
        <EmptyTitle>{mensagensErro.erro_interno}</EmptyTitle>
      </EmptyHeader>
      <Button variant="outline" onClick={onTentarDeNovo}>
        Tentar de novo
      </Button>
    </Empty>
  )
}

export const textoSemConexao =
  'Sem conexão com a internet. Seu rascunho está guardado e as ações voltam quando a conexão voltar.'

// Acompanha a conexão do aparelho: as telas desabilitam as ações que mudam a etapa enquanto estiver sem rede.
export function useConectado() {
  const [conectado, setConectado] = useState(() => navigator.onLine)
  useEffect(() => {
    const ligar = () => setConectado(true)
    const desligar = () => setConectado(false)
    addEventListener('online', ligar)
    addEventListener('offline', desligar)
    return () => {
      removeEventListener('online', ligar)
      removeEventListener('offline', desligar)
    }
  }, [])
  return conectado
}

// "Sem conexão": faixa no topo.
export function FaixaSemConexao() {
  const conectado = useConectado()
  if (conectado) return null
  return (
    <p role="status" className="sticky top-0 z-20 bg-muted px-4 py-2 text-center text-sm text-foreground">
      {textoSemConexao}
    </p>
  )
}


// Confirmação que a tela anterior manda junto com a navegação (por exemplo "Manuscrito enviado…").
export function useAvisoDaNavegacao(): string | null {
  const estado: unknown = useLocation().state
  return typeof estado === 'object' && estado !== null && 'aviso' in estado && typeof estado.aviso === 'string' ? estado.aviso : null
}

export function AvisoDaNavegacao({ aviso }: { aviso: string | null }) {
  if (!aviso) return null
  return <p role="status" className="rounded-lg border border-border p-3">{aviso}</p>
}
