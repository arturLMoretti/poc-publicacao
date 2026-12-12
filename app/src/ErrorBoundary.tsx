// Adaptado do rede-social-eq: um erro de renderização derruba só a tela, não o app.
// `reset` muda quando a pessoa troca de tela (o Shell passa a rota): aí a tela nova tenta de novo.
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErroInesperado } from './estados'

export class ErrorBoundary extends Component<{ children: ReactNode; reset?: unknown }, { error?: Error }> {
  override state: { error?: Error } = {}

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  // Só o nome do erro: a mensagem pode trazer texto da tela (AM-022).
  override componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('Erro na tela:', error.name)
  }

  override componentDidUpdate(prev: { reset?: unknown }) {
    if (this.state.error && prev.reset !== this.props.reset) this.setState({ error: undefined })
  }

  override render() {
    if (!this.state.error) return this.props.children
    return <ErroInesperado onTentarDeNovo={() => this.setState({ error: undefined })} />
  }
}
