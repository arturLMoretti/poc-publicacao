import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { ErrorBoundary } from './ErrorBoundary'
import { Rotas } from './rotas'

const raiz = document.getElementById('root')
if (!raiz) throw new Error('Elemento #root não encontrado')
createRoot(raiz).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <Rotas />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
