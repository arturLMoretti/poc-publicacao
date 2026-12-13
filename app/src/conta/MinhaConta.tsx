// Minha conta: dados, troca de senha, segundo fator, meus dados (RF-029 a RF-032) e sair.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { SENHA_MINIMO } from '@poc/compartilhado/contas.ts'
import { pedir } from '@/api'
import { Button, buttonVariants } from '@/components/ui/button'
import { dicaSenha } from './AceitarConvite'
import { Campo, Formulario, texto } from './Formulario'
import { CAMINHO_SEGUNDO_FATOR, semCorpo, useSessao } from './sessao'

export function MinhaConta() {
  const { eu, recarregar } = useSessao()
  const navegar = useNavigate()
  const [senhaTrocada, setSenhaTrocada] = useState(false)
  if (!eu) return null

  async function sair() {
    await pedir(semCorpo, 'DELETE', '/api/sessao').catch(() => null)
    await recarregar()
    await navegar('/entrar', { replace: true })
  }

  return (
    <section aria-labelledby="titulo-conta" className="space-y-8">
      <div>
        <h1 id="titulo-conta" className="text-xl font-semibold">Minha conta</h1>
        <p className="mt-2">{eu.nome}</p>
        <p className="text-muted-foreground">{eu.email}{eu.papel === 'admin' && ' · admin'}</p>
        <Link to="/meus-dados" className={`${buttonVariants({ variant: 'outline' })} mt-3`}>Meus dados</Link>
      </div>
      <div className="space-y-2">
        <h2 className="font-medium">Segundo fator</h2>
        {eu.segundoFatorAtivo ? (
          <p className="text-muted-foreground">Ligado.</p>
        ) : (
          <Link to={CAMINHO_SEGUNDO_FATOR} className={buttonVariants({ variant: 'outline' })}>Ligar segundo fator</Link>
        )}
      </div>
      <div className="space-y-2">
        <h2 className="font-medium">Trocar senha</h2>
        {senhaTrocada && <p role="status">Senha trocada. As outras sessões foram encerradas.</p>}
        <Formulario
          botao="Trocar senha"
          aoEnviar={async (dados) => {
            await pedir(semCorpo, 'POST', '/api/eu/senha', { senhaAtual: texto(dados, 'senhaAtual'), senhaNova: texto(dados, 'senhaNova') })
            setSenhaTrocada(true)
          }}
        >
          <Campo required label="Senha atual" name="senhaAtual" type="password" autoComplete="current-password" />
          <Campo required label="Senha nova" name="senhaNova" type="password" autoComplete="new-password" minLength={SENHA_MINIMO} descricao={dicaSenha} />
        </Formulario>
      </div>
      <Button variant="outline" onClick={() => void sair()}>Sair</Button>
    </section>
  )
}
