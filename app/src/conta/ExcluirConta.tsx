// Excluir minha conta (RF-032; FL-018; AM-006). Antes de excluir, quem tem publicações vê que elas continuam no ar e
// pode pedir a retirada de cada uma (RF-033). A exclusão pede a senha e a confirmação; depois a sessão acaba.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { EXPLICACAO_EXCLUSAO, MENSAGEM_FALHA_EXCLUSAO, mensagemTemPublicacoes, meusDados, type Autoria } from '@poc/compartilhado/meus-dados.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { Campo, ErroForm } from './Formulario'
import { semCorpo, useSessao } from './sessao'

const noAr = (a: Autoria) => a.registro !== null && a.situacaoPublicacao !== 'retirada'

export function ExcluirConta() {
  const { itens: d, erro } = useLista(meusDados, '/api/eu/dados')
  if (!d) return <EstadoDaLista erro={erro} carregando />
  const publicacoes = d.autorias.filter(noAr)
  return (
    <section aria-labelledby="titulo-excluir" className="space-y-4">
      <Link to="/meus-dados" className="text-sm underline">Voltar para Meus dados</Link>
      <h1 id="titulo-excluir" className="text-xl font-semibold">Excluir minha conta</h1>
      <p>{EXPLICACAO_EXCLUSAO}</p>
      {publicacoes.length > 0 && (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <p>{mensagemTemPublicacoes(publicacoes.length)}</p>
          <ul className="space-y-1">
            {publicacoes.map((a) => (
              <li key={a.manuscritoId}>
                {a.titulo} · REQ/{a.registro} · <Link to={`/m/${a.manuscritoId}/retirada`} className="underline">Pedir retirada</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Confirmar />
    </section>
  )
}

function Confirmar() {
  const { recarregar } = useSessao()
  const navegar = useNavigate()
  const [senha, setSenha] = useState('')
  const [confirmo, setConfirmo] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [erro, setErro] = useState<string[] | null>(null)
  async function excluir() {
    setExcluindo(true)
    setErro(null)
    try {
      await pedir(semCorpo, 'DELETE', '/api/eu', { senha, confirmo })
      await recarregar()
      await navegar('/entrar', { replace: true })
    } catch (e) {
      setErro(e instanceof ErroDaApi && e.status < 500 ? mensagemDeErro(e) : [MENSAGEM_FALHA_EXCLUSAO])
      setExcluindo(false)
    }
  }
  return (
    <div className="space-y-3">
      <Campo required label="Sua senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} className="mt-1" />
        <span>Entendo que a exclusão não pode ser desfeita.</span>
      </label>
      {erro && <ErroForm mensagens={erro} />}
      <Button variant="destructive" disabled={excluindo || !confirmo || senha === ''} onClick={() => void excluir()}>
        {excluindo ? 'Excluindo…' : 'Excluir minha conta'}
      </Button>
    </div>
  )
}
