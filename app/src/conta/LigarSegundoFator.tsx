// Ligar o segundo fator (AM-005): confirma a senha, mostra o QR e os códigos de recuperação, e confere o primeiro código.
// Admin e editores chegam aqui antes de qualquer outra tela enquanto não ligarem.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { segundoFatorNovo } from '@poc/compartilhado/contas.ts'
import type { z } from 'zod'
import { pedir } from '@/api'
import { CodigoQr } from './CodigoQr'
import { Campo, Formulario, texto } from './Formulario'
import { semCorpo, useSessao } from './sessao'

type Novo = z.infer<typeof segundoFatorNovo>

// Chave para digitar à mão, para quem não consegue ler o QR.
export function chaveDoUri(uri: string): string {
  return new URL(uri).searchParams.get('secret') ?? ''
}

export function LigarSegundoFator() {
  const { eu, recarregar } = useSessao()
  const navegar = useNavigate()
  const [novo, setNovo] = useState<Novo | null>(null)

  if (eu?.segundoFatorAtivo) {
    return (
      <section aria-labelledby="titulo-2fa">
        <h1 id="titulo-2fa" className="mb-4 text-xl font-semibold">Segundo fator</h1>
        <p>O segundo fator está ligado na sua conta.</p>
      </section>
    )
  }

  return (
    <section aria-labelledby="titulo-2fa" className="space-y-4">
      <h1 id="titulo-2fa" className="text-xl font-semibold">Ligar o segundo fator</h1>
      {eu?.precisaSegundoFator && <p className="text-muted-foreground">Quem é admin ou editor precisa do segundo fator para usar o app.</p>}
      {novo ? (
        <ConfirmarCodigo
          novo={novo}
          aoConfirmar={async () => {
            await recarregar()
            await navegar('/conta', { replace: true })
          }}
        />
      ) : (
        <Formulario
          botao="Continuar"
          aoEnviar={async (dados) => setNovo(await pedir(segundoFatorNovo, 'POST', '/api/eu/segundo-fator', { senha: texto(dados, 'senha') }))}
        >
          <Campo required label="Sua senha" name="senha" type="password" autoComplete="current-password" />
        </Formulario>
      )}
    </section>
  )
}

function ConfirmarCodigo({ novo, aoConfirmar }: { novo: Novo; aoConfirmar: () => Promise<void> }) {
  return (
    <div className="space-y-4">
      <p>Leia o QR com um app autenticador (por exemplo, o do seu celular) e digite o código de 6 dígitos que ele mostrar.</p>
      <CodigoQr texto={novo.uri} rotulo="QR code do segundo fator" />
      <p className="text-sm text-muted-foreground">
        Sem câmera? Digite esta chave no app: <code className="break-all font-mono text-foreground">{chaveDoUri(novo.uri)}</code>
      </p>
      <div>
        <h2 className="font-medium">Códigos de recuperação</h2>
        <p className="text-sm text-muted-foreground">Guarde num lugar seguro. Cada um serve uma vez, se você perder o celular. Eles não aparecem de novo.</p>
        <ul aria-label="Códigos de recuperação" className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm">
          {novo.codigosRecuperacao.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
      <Formulario
        botao="Ligar segundo fator"
        aoEnviar={async (dados) => {
          await pedir(semCorpo, 'POST', '/api/eu/segundo-fator/confirmar', { codigo: texto(dados, 'codigo') })
          await aoConfirmar()
        }}
      >
        <Campo required label="Código do app" name="codigo" autoComplete="one-time-code" inputMode="numeric" />
      </Formulario>
    </div>
  )
}
