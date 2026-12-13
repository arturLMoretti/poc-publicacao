// Exportar meus dados (RF-031; FL-017; AM-006, AM-023): pedir o arquivo, acompanhar e baixar com a senha.
import { useState } from 'react'
import { z } from 'zod'
import {
  exportacao,
  MENSAGEM_EXPORTACAO_EM_PREPARO,
  MENSAGEM_EXPORTACAO_FALHOU,
  MENSAGEM_EXPORTACAO_PRONTA,
  type Exportacao,
} from '@poc/compartilhado/meus-dados.ts'
import { respostaErro } from '@poc/compartilhado/erros.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { Campo, ErroForm, Formulario, texto } from './Formulario'

const comMensagem = z.object({ mensagem: z.string() })

// O arquivo vem como anexo; o navegador o salva por um link temporário, sem passar pelo esquema de JSON.
async function baixarArquivo(senha: string) {
  const resposta = await fetch('/api/eu/exportacao/arquivo', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ senha }),
  })
  if (!resposta.ok) {
    const lido = respostaErro.safeParse(await resposta.json().catch(() => null))
    if (lido.success) throw new ErroDaApi(resposta.status, lido.data)
    throw new Error('falha ao baixar')
  }
  const url = URL.createObjectURL(await resposta.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = 'meus-dados.json'
  link.click()
  URL.revokeObjectURL(url)
}

export function ExportarMeusDados() {
  const { itens: e, erro, carregar } = useLista(exportacao, '/api/eu/exportacao')
  const [aviso, setAviso] = useState<string | null>(null)
  const [erroPedido, setErroPedido] = useState<string[] | null>(null)
  async function pedirExportacao() {
    setErroPedido(null)
    try {
      setAviso((await pedir(comMensagem, 'POST', '/api/eu/exportacao')).mensagem)
      await carregar()
    } catch (falha) {
      setErroPedido(mensagemDeErro(falha))
    }
  }
  return (
    <div className="space-y-2">
      <h2 className="font-medium">Exportar meus dados</h2>
      <p className="text-sm text-muted-foreground">Um arquivo JSON com seu perfil, manuscritos, pareceres que escreveu, declarações e avisos.</p>
      {e ? <Situacao e={e} aviso={aviso} aoPedir={pedirExportacao} /> : <EstadoDaLista erro={erro} carregando />}
      {erroPedido && <ErroForm mensagens={erroPedido} />}
    </div>
  )
}

function Situacao({ e, aviso, aoPedir }: { e: Exportacao; aviso: string | null; aoPedir: () => Promise<void> }) {
  if (e.situacao === 'pedida') return <p role="status">{aviso ?? MENSAGEM_EXPORTACAO_EM_PREPARO}</p>
  const pedirDeNovo = <Button variant="outline" onClick={() => void aoPedir()}>{e.situacao === null ? 'Pedir exportação' : 'Pedir de novo'}</Button>
  if (e.situacao === 'falhou') return <><p role="alert">{MENSAGEM_EXPORTACAO_FALHOU}</p>{pedirDeNovo}</>
  if (e.situacao === 'pronta') return <><Baixar expiraEm={e.expiraEm ?? ''} />{pedirDeNovo}</>
  return <>{aviso && <p role="status">{aviso}</p>}{pedirDeNovo}</>
}

function Baixar({ expiraEm }: { expiraEm: string }) {
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p role="status">{MENSAGEM_EXPORTACAO_PRONTA} O arquivo fica disponível até {dataCurta(expiraEm)}.</p>
      <Formulario botao="Baixar arquivo" aoEnviar={(dados) => baixarArquivo(texto(dados, 'senha'))}>
        <Campo required label="Sua senha" name="senha" type="password" autoComplete="current-password" descricao="Pedimos a senha de novo para proteger seus dados." />
      </Formulario>
    </div>
  )
}
