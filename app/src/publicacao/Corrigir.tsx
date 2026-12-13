// Correção de uma publicação (RF-023; FL-010): o editor parte da versão atual, muda o que precisa e escreve a nota
// do que mudou. A página do registro passa a abrir a versão nova e guarda as anteriores.
import { useState } from 'react'
import type { EntradaCorrecao } from '@poc/compartilhado/correcao.ts'
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { caminhoDoRegistro, publicacao as esquemaPublicacao, type Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Campo, ErroForm } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { CamposDoResumo, PassoTexto, palavrasDe } from '@/manuscritos/PassosRascunho'
import { CampoLongo } from '@/revistas/campos'
import { ComPublicacao, useVoltarComAviso, Voltar } from './comum'

export const RETIRADA_NAO_MUDA = 'Esta publicação foi retirada e não muda mais.'
export const CORRECAO_PUBLICADA = 'Correção publicada. A página do registro já mostra a versão nova com a nota.'

type Form = Omit<EntradaCorrecao, 'secoes'> & { palavrasTexto: string; secoes: { chave: string; titulo: string; texto: string }[] }

export function formDe(p: Publicacao): Form {
  return {
    titulo: p.titulo,
    resumo: p.resumo,
    resumoSimples: p.resumoSimples,
    palavrasChave: p.palavrasChave,
    palavrasTexto: p.palavrasChave.join(', '),
    autores: p.autores,
    secoes: MODELO_SECOES.map((m) => ({ chave: m.chave, titulo: m.titulo, texto: p.secoes?.find((s) => s.chave === m.chave)?.texto ?? '' })),
    nota: '',
  }
}

export const paraApi = ({ palavrasTexto, secoes, ...resto }: Form) => ({
  ...resto,
  palavrasChave: palavrasDe(palavrasTexto),
  secoes: secoes.map(({ chave, texto }) => ({ chave, texto })),
})

export function Corrigir() {
  return <ComPublicacao>{(m) => <Carregar id={m.id} sufixo={m.registro} />}</ComPublicacao>
}

function Carregar({ id, sufixo }: { id: string; sufixo: string }) {
  const { itens: p, erro } = useLista(esquemaPublicacao, `/api/publicacoes/${encodeURIComponent(sufixo)}`)
  if (!p) return <EstadoDaLista erro={erro} carregando />
  if (p.situacao === 'retirada') {
    return (
      <section className="space-y-2">
        <p>{RETIRADA_NAO_MUDA}</p>
        <Voltar id={id} />
      </section>
    )
  }
  return <Edicao id={id} p={p} />
}

function Edicao({ id, p }: { id: string; p: Publicacao }) {
  const [form, setForm] = useState(() => formDe(p))
  const [erro, setErro] = useState<string[] | null>(null)
  const [enviando, setEnviando] = useState(false)
  const voltar = useVoltarComAviso(id)
  const mudar = (m: Partial<Form>) => setForm((f) => ({ ...f, ...m }))
  async function publicar() {
    setEnviando(true)
    setErro(null)
    try {
      await pedir(esquemaPublicacao, 'POST', `/api/publicacoes/${encodeURIComponent(p.sufixo)}/correcao`, paraApi(form))
      voltar(CORRECAO_PUBLICADA)
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }
  return (
    <section aria-labelledby="titulo-corrigir" className="space-y-4">
      <Voltar id={id} />
      <h1 id="titulo-corrigir" className="text-xl font-semibold">Corrigir a publicação</h1>
      <p className="text-sm text-muted-foreground">
        A versão {p.versaoAtual + 1} entra no lugar da {p.versaoAtual} na <a href={caminhoDoRegistro(p.sufixo)} className="underline">página do registro</a>, com a
        nota. As versões anteriores continuam no ar.
      </p>
      <PassoTexto form={form} mudar={mudar} />
      <CamposDoResumo form={{ ...form, declaracaoConflito: null }} mudar={mudar} />
      <CampoLongo label="Resumo em linguagem simples" rows={4} value={form.resumoSimples ?? ''} onChange={(e) => mudar({ resumoSimples: e.target.value })} />
      <AutoresDaCorrecao autores={form.autores} mudar={(autores) => mudar({ autores })} />
      <CampoLongo label="Nota da correção" rows={3} value={form.nota} onChange={(e) => mudar({ nota: e.target.value })} />
      <p className="text-sm text-muted-foreground">A nota diz o que mudou e fica visível na página, ao lado da data.</p>
      {erro && <ErroForm mensagens={erro} />}
      <Button disabled={enviando} onClick={() => void publicar()}>{enviando ? 'Publicando…' : 'Publicar a correção'}</Button>
    </section>
  )
}

type Autor = EntradaCorrecao['autores'][number]

// Nome, afiliação e ORCID de cada autor, na ordem publicada. Mudar a autoria em si é outro pedido (RF-030).
function AutoresDaCorrecao({ autores, mudar }: { autores: Autor[]; mudar: (a: Autor[]) => void }) {
  const mudarUm = (i: number, m: Partial<Autor>) => mudar(autores.map((a, k) => (k === i ? { ...a, ...m } : a)))
  return (
    <fieldset className="space-y-3">
      <legend className="font-medium">Autores, na ordem publicada</legend>
      {autores.map((a, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-3">
          <Campo label={`Nome do autor ${i + 1}`} value={a.nome} onChange={(e) => mudarUm(i, { nome: e.target.value })} />
          <Campo label={`Afiliação do autor ${i + 1}`} value={a.afiliacao ?? ''} onChange={(e) => mudarUm(i, { afiliacao: e.target.value })} />
          <Campo label={`ORCID do autor ${i + 1} (opcional)`} value={a.orcid ?? ''} onChange={(e) => mudarUm(i, { orcid: e.target.value })} />
        </div>
      ))}
    </fieldset>
  )
}
