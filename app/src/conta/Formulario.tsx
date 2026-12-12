// Peças das telas de conta, adaptadas do AuthForm e do Campo do rede-social-eq (Login.tsx, ui.tsx).
import { useId, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { mensagemDeErro } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'

// Moldura das telas de fora do app (entrar, convite, troca de senha por link).
export function TelaDeConta({ subtitulo, children }: { subtitulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-sm px-6 pt-16 pb-10">
      <h1 className="text-center text-3xl font-semibold">Publicação científica</h1>
      <p className="mt-2 text-center text-muted-foreground">{subtitulo}</p>
      <div className="mt-8">{children}</div>
    </main>
  )
}

export function Campo({ label, descricao, ...input }: { label: string; descricao?: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} {...input} className="h-10 text-base" />
      {descricao && <FieldDescription>{descricao}</FieldDescription>}
    </Field>
  )
}

// Erro de um formulário: a mensagem já vem em português, uma linha por campo a corrigir.
export function ErroForm({ mensagens }: { mensagens: string[] }) {
  return (
    <Alert variant="destructive" role="alert">
      {mensagens.map((m) => (
        <AlertDescription key={m} className="text-destructive">
          {m}
        </AlertDescription>
      ))}
    </Alert>
  )
}

export function Formulario(props: { botao: string; aoEnviar: (dados: FormData) => Promise<void>; children: ReactNode }) {
  const [erro, setErro] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setOcupado(true)
    setErro([])
    try {
      await props.aoEnviar(new FormData(evento.currentTarget))
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)}>
      <FieldGroup className="gap-3">
        {props.children}
        {erro.length > 0 && <ErroForm mensagens={erro} />}
        <Button type="submit" size="lg" disabled={ocupado} className="mt-2 h-10 w-full">
          {ocupado && <Spinner data-icon="inline-start" />}
          {props.botao}
        </Button>
      </FieldGroup>
    </form>
  )
}

export const texto = (dados: FormData, nome: string) => String(dados.get(nome) ?? '')
