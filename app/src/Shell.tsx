// Moldura das telas internas, adaptada do Shell do rede-social-eq: menu lateral no computador, barra de baixo no celular.
// Os itens do menu entram com os lotes que criam cada tela (plano de implementação).
import { NavLink, Outlet, useLocation } from 'react-router'
import { useSessao } from './conta/sessao'
import { ErrorBoundary } from './ErrorBoundary'
import { FaixaSemConexao } from './estados'
import { useNaoLidos } from './atividade/naoLidos'

type Item = { to: string; label: string; icon: string }

// Ícones de traço, 24×24
const inicio: Item = { to: '/', label: 'Início', icon: 'M3.5 10 12 3l8.5 7v10.5H15v-6H9v6H3.5z' }
const revistas: Item = { to: '/revistas', label: 'Revistas', icon: 'M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h10.5' }
const manuscritos: Item = { to: '/manuscritos', label: 'Meus manuscritos', icon: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M9.5 12h6M9.5 15.5h6' }
const revisoes: Item = { to: '/revisoes', label: 'Revisões', icon: 'M4 5.5h16v10H9l-5 4zM8 9.5h8M8 12.5h5' }
const atividade: Item = { to: '/atividade', label: 'Atividade', icon: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0' }
const gestao: Item = { to: '/gestao', label: 'Gestão', icon: 'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M10 16v4' }
const conta: Item = { to: '/conta', label: 'Conta', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0' }

export default function Shell() {
  const { pathname } = useLocation()
  const { eu } = useSessao()
  const naoLidos = useNaoLidos(pathname)
  const itens = eu?.papel === 'admin' ? [inicio, revistas, manuscritos, revisoes, atividade, gestao, conta] : [inicio, revistas, manuscritos, revisoes, atividade, conta]
  return (
    <div className="max-md:overflow-x-clip md:flex">
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-10 flex print:hidden justify-around border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:justify-start md:gap-1 md:border-t-0 md:border-r md:p-3"
      >
        <p className="hidden px-3 py-6 text-xl font-semibold md:block">Publicação científica</p>
        {itens.map((item) => (
          <ItemDoMenu key={item.to} item={item} contagem={item === atividade ? naoLidos : 0} />
        ))}
      </nav>
      <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pt-3 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pt-6 md:pb-6">
        <FaixaSemConexao />
        <ErrorBoundary reset={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  )
}

function ItemDoMenu({ item, contagem }: { item: Item; contagem: number }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        `group flex items-center gap-4 rounded-lg p-3 transition-colors duration-150 hover:bg-muted ${isActive ? 'font-semibold text-foreground' : 'text-muted-foreground'}`
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative">
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-6 fill-none stroke-current"
              strokeWidth={isActive ? 2.5 : 1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={item.icon} />
            </svg>
            {contagem > 0 && (
              <span aria-hidden="true" className="absolute -top-1.5 -right-2 min-w-5 rounded-full bg-primary px-1 text-center text-xs leading-5 text-primary-foreground">
                {contagem > 9 ? '9+' : contagem}
              </span>
            )}
          </span>
          <span className="sr-only md:not-sr-only">
            {item.label}
            {contagem > 0 && <span className="sr-only">, {contagem === 1 ? '1 aviso novo' : `${contagem} avisos novos`}</span>}
          </span>
        </>
      )}
    </NavLink>
  )
}
