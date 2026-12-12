// Aceitar convite (FL-014): confere o link, pede nome e senha, cria a conta e já entra.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { conviteAberto, respostaEntrar, SENHA_MINIMO } from '@poc/compartilhado/contas.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Skeleton } from '@/components/ui/skeleton'
import { Campo, ErroForm, Formulario, TelaDeConta, texto } from './Formulario'
import { useSessao } from './sessao'

export const dicaSenha = `Pelo menos ${SENHA_MINIMO} caracteres. Senhas que já vazaram em outros sites são recusadas.`

// Estado de um link de uso único: carregando, válido (com o e-mail) ou recusado (com a mensagem).
export function useLinkAberto(caminho: string) {
  const [estado, setEstado] = useState<{ email?: string; erro?: string[] }>({})
  useEffect(() => {
    pedir(conviteAberto, 'GET', caminho).then(
      ({ email }) => setEstado({ email }),
      (erro: unknown) => setEstado({ erro: mensagemDeErro(erro) }),
    )
  }, [caminho])
  return estado
}

export function AceitarConvite() {
  const { token = '' } = useParams()
  const caminho = `/api/convites/aberto/${encodeURIComponent(token)}`
  const { email, erro } = useLinkAberto(caminho)
  const { recarregar } = useSessao()
  const navegar = useNavigate()

  return (
    <TelaDeConta subtitulo="Você foi convidado. Crie sua conta.">
      {erro && <ErroForm mensagens={erro} />}
      {!erro && !email && <Skeleton aria-label="Carregando" className="h-40" />}
      {email && (
        <Formulario
          botao="Criar conta"
          aoEnviar={async (dados) => {
            await pedir(respostaEntrar, 'POST', caminho, { nome: texto(dados, 'nome'), senha: texto(dados, 'senha') })
            await recarregar()
            await navegar('/', { replace: true })
          }}
        >
          <Campo label="E-mail" value={email} readOnly />
          <Campo required label="Nome completo" name="nome" autoComplete="name" maxLength={120} />
          <Campo required label="Senha" name="senha" type="password" autoComplete="new-password" minLength={SENHA_MINIMO} descricao={dicaSenha} />
        </Formulario>
      )}
    </TelaDeConta>
  )
}
