// Quem está logado, para o app inteiro, e as portas das telas: sem sessão vai para Entrar; admin ou editor
// sem segundo fator vai ligar o segundo fator antes de qualquer outra tela (AM-005).
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { z } from 'zod'
import { eu as esquemaEu, type Eu } from '@poc/compartilhado/contas.ts'
import { ErroDaApi, pedir } from '@/api'
import { Skeleton } from '@/components/ui/skeleton'
import { ErroInesperado, SemAcesso } from '@/estados'
import { esquecerDadosDoAparelho } from './aparelho'

interface Sessao {
  // undefined enquanto carrega; null sem sessão.
  eu: Eu | null | undefined
  // Sem resposta da API (rede ou erro inesperado): a tela oferece tentar de novo.
  falhou: boolean
  recarregar: () => Promise<void>
}

const ContextoSessao = createContext<Sessao>({ eu: undefined, falhou: false, recarregar: async () => {} })

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [eu, setEu] = useState<Eu | null | undefined>(undefined)
  const [falhou, setFalhou] = useState(false)
  // O estado só muda quando a resposta chega, nunca no meio do efeito.
  const buscar = useCallback(
    () =>
      pedir(esquemaEu, 'GET', '/api/eu').then(
        (lido) => {
          setFalhou(false)
          setEu(lido)
        },
        (erro: unknown) => {
          const semSessao = erro instanceof ErroDaApi && erro.status === 401
          setFalhou(!semSessao)
          if (!semSessao) return
          esquecerDadosDoAparelho()
          setEu(null)
        },
      ),
    [],
  )
  useEffect(() => {
    void buscar()
  }, [buscar])
  return <ContextoSessao value={{ eu, falhou, recarregar: buscar }}>{children}</ContextoSessao>
}

export const useSessao = () => useContext(ContextoSessao)

export const CAMINHO_SEGUNDO_FATOR = '/conta/segundo-fator'

export function ExigeSessao() {
  const { eu, falhou, recarregar } = useSessao()
  const { pathname } = useLocation()
  if (falhou) return <ErroInesperado onTentarDeNovo={() => void recarregar()} />
  if (eu === undefined) return <Skeleton aria-label="Carregando" className="m-6 h-32" />
  if (eu === null) return <Navigate to={`/entrar?volta=${encodeURIComponent(pathname)}`} replace />
  if (eu.precisaSegundoFator && !eu.segundoFatorAtivo && pathname !== CAMINHO_SEGUNDO_FATOR) {
    return <Navigate to={CAMINHO_SEGUNDO_FATOR} replace />
  }
  return <Outlet />
}

export function ExigeAdmin() {
  const { eu } = useSessao()
  return eu?.papel === 'admin' ? <Outlet /> : <SemAcesso />
}

// Resposta 204 das rotas que não devolvem nada.
export const semCorpo = z.null()
