// Trocar a senha pelo link que o admin gerou (FL-014, AM-004). Depois, a pessoa entra com a senha nova.
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { SENHA_MINIMO } from '@poc/compartilhado/contas.ts'
import { pedir } from '@/api'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { dicaSenha, useLinkAberto } from './AceitarConvite'
import { Campo, ErroForm, Formulario, TelaDeConta, texto } from './Formulario'
import { semCorpo } from './sessao'

export function TrocarSenhaPorLink() {
  const { token = '' } = useParams()
  const caminho = `/api/troca-senha/${encodeURIComponent(token)}`
  const { email, erro } = useLinkAberto(caminho)
  const [pronto, setPronto] = useState(false)

  if (pronto) {
    return (
      <TelaDeConta subtitulo="Senha trocada. As sessões abertas foram encerradas.">
        <Link to="/entrar" className={buttonVariants({ className: 'w-full' })}>
          Entrar
        </Link>
      </TelaDeConta>
    )
  }

  return (
    <TelaDeConta subtitulo="Escolha uma senha nova.">
      {erro && <ErroForm mensagens={erro} />}
      {!erro && !email && <Skeleton aria-label="Carregando" className="h-32" />}
      {email && (
        <Formulario
          botao="Trocar senha"
          aoEnviar={async (dados) => {
            await pedir(semCorpo, 'POST', caminho, { senha: texto(dados, 'senha') })
            setPronto(true)
          }}
        >
          <Campo label="E-mail" value={email} readOnly />
          <Campo required label="Senha nova" name="senha" type="password" autoComplete="new-password" minLength={SENHA_MINIMO} descricao={dicaSenha} />
        </Formulario>
      )}
    </TelaDeConta>
  )
}
