// Entrar (TRD §4): e-mail e senha; quem tem segundo fator digita o código do app autenticador em seguida.
import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { respostaEntrar } from '@poc/compartilhado/contas.ts'
import { pedir } from '@/api'
import { Campo, Formulario, TelaDeConta, texto } from './Formulario'
import { semCorpo, useSessao } from './sessao'

// Só caminhos do próprio app: "volta" nunca leva para outro site.
function destino(volta: string | null): string {
  return volta?.startsWith('/') && !volta.startsWith('//') ? volta : '/'
}

export function Entrar() {
  const { eu, recarregar } = useSessao()
  const navegar = useNavigate()
  const [busca] = useSearchParams()
  const [pedeCodigo, setPedeCodigo] = useState(false)
  const voltar = destino(busca.get('volta'))

  if (eu) return <Navigate to={voltar} replace />

  async function concluir() {
    await recarregar()
    await navegar(voltar, { replace: true })
  }

  if (pedeCodigo) {
    return (
      <TelaDeConta subtitulo="Digite o código de 6 dígitos do app autenticador, ou um código de recuperação.">
        <Formulario
          botao="Confirmar"
          aoEnviar={async (dados) => {
            await pedir(semCorpo, 'POST', '/api/sessao/segundo-fator', { codigo: texto(dados, 'codigo') })
            await concluir()
          }}
        >
          <Campo required label="Código" name="codigo" autoComplete="one-time-code" />
        </Formulario>
      </TelaDeConta>
    )
  }

  return (
    <TelaDeConta subtitulo="Entre na sua conta">
      <Formulario
        botao="Entrar"
        aoEnviar={async (dados) => {
          const { segundoFator } = await pedir(respostaEntrar, 'POST', '/api/sessao', { email: texto(dados, 'email'), senha: texto(dados, 'senha') })
          if (segundoFator) setPedeCodigo(true)
          else await concluir()
        }}
      >
        <Campo required label="E-mail" name="email" type="email" autoComplete="email" />
        <Campo required label="Senha" name="senha" type="password" autoComplete="current-password" />
      </Formulario>
      <p className="mt-6 text-center text-sm text-muted-foreground">Esqueceu a senha? Peça ao admin um link para trocar.</p>
    </TelaDeConta>
  )
}
