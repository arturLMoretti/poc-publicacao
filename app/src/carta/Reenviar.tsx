// Reenviar (RF-013, RF-014; FL-003): o autor edita a nova versão, responde cada ponto e vê os avisos das cinco
// checagens enquanto escreve. O rascunho da carta vai para a API ao guardar; o resumo das mudanças fica neste
// aparelho até o envio. Enviar com avisos pede confirmação, e os avisos ficam na linha do tempo.
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { cartaEmEdicao, MAX_RESUMO_MUDANCAS, type CartaEmEdicao } from '@poc/compartilhado/carta.ts'
import { manuscrito as esquemaManuscrito } from '@poc/compartilhado/manuscritos.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { CamposDoResumo, CamposFinais, PassoTexto } from '@/manuscritos/PassosRascunho'
import { dataDia } from '@/manuscritos/textos'
import { CampoLongo } from '@/revistas/campos'
import { horaCurta } from '@/revisao/textos'
import { avisosDoForm, esquecerResumo, formDaCarta, guardarResumo, pedidoDoForm, resumoGuardado, type FormCarta, type TextoCarta } from './formCarta'
import { ListaAvisos, RespostasCarta } from './RespostasCarta'
import { linhaDaDecisao, prazoVencido } from './textos'

export function Reenviar() {
  const { id = '' } = useParams()
  const { itens: c, erro } = useLista(cartaEmEdicao, `/api/manuscritos/${encodeURIComponent(id)}/carta`)
  return (
    <section aria-labelledby="titulo-reenviar" className="space-y-4">
      <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <h1 id="titulo-reenviar" className="text-xl font-semibold">Nova versão e carta de resposta</h1>
      {c ? <Edicao id={id} carta={c} /> : <EstadoDaLista erro={erro} carregando />}
    </section>
  )
}

function Edicao({ id, carta }: { id: string; carta: CartaEmEdicao }) {
  const [form, setForm] = useState<FormCarta>(() => formDaCarta(carta))
  const [resumo, setResumo] = useState(() => resumoGuardado(id))
  const [salvoEm, setSalvoEm] = useState<string | null>(null)
  const avisos = useMemo(() => avisosDoForm(carta, form), [carta, form])
  const mudarTexto = (m: Partial<TextoCarta>) => setForm({ ...form, texto: { ...form.texto, ...m } })
  async function salvar() {
    await pedir(cartaEmEdicao, 'PUT', `/api/manuscritos/${id}/carta`, pedidoDoForm(form))
    setSalvoEm(new Date().toISOString())
  }
  return (
    <div className="space-y-6">
      <div className="space-y-1 rounded-lg border border-border p-3">
        <p className="font-medium">{linhaDaDecisao(carta.decisao, carta.prazoRespostaEm)}</p>
        <p className="whitespace-pre-line text-sm">{carta.mensagem}</p>
        <p className="text-sm text-muted-foreground">A nova versão será a V{carta.versao + 1}. Autores e licença continuam os da V{carta.versao}.</p>
      </div>
      <section aria-labelledby="titulo-texto-novo" className="space-y-4">
        <h2 id="titulo-texto-novo" className="font-medium">Texto da nova versão</h2>
        <PassoTexto form={form.texto} mudar={mudarTexto} />
        <CamposDoResumo form={form.texto} mudar={mudarTexto} />
        <CamposFinais form={form.texto} mudar={mudarTexto} />
      </section>
      <RespostasCarta
        pontos={carta.pontos}
        respostas={form.respostas}
        secoes={form.texto.secoes}
        mudar={(r) => setForm({ ...form, respostas: form.respostas.map((x) => (x.ponto === r.ponto ? r : x)) })}
      />
      <ListaAvisos avisos={avisos} />
      <CampoLongo
        label="Resumo das mudanças"
        rows={4}
        maxLength={MAX_RESUMO_MUDANCAS}
        value={resumo}
        onChange={(e) => {
          setResumo(e.target.value)
          guardarResumo(id, e.target.value)
        }}
      />
      <p className="text-sm text-muted-foreground">O resumo fica guardado neste aparelho até você enviar.</p>
      {prazoVencido(carta.prazoRespostaEm) ? (
        <p role="alert">O prazo para reenviar terminou em {dataDia(carta.prazoRespostaEm ?? '')}. Fale com o editor para reabrir.</p>
      ) : (
        <Acoes id={id} avisos={avisos.length} resumo={resumo} salvar={salvar} salvoEm={salvoEm} />
      )}
    </div>
  )
}

type PropsAcoes = { id: string; avisos: number; resumo: string; salvar: () => Promise<void>; salvoEm: string | null }

function Acoes({ id, avisos, resumo, salvar, salvoEm }: PropsAcoes) {
  const navegar = useNavigate()
  const [erro, setErro] = useState<string[] | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  async function fazer(acao: () => Promise<void>) {
    setOcupado(true)
    setErro(null)
    try {
      await acao()
    } catch (e) {
      // A API achou avisos que a tela não mostrava: pede a confirmação.
      if (e instanceof ErroDaApi && e.status === 409 && e.corpo.campos?.some((c) => c.campo === 'avisos')) setConfirmar(true)
      setErro(mensagemDeErro(e))
    } finally {
      setOcupado(false)
    }
  }
  const enviar = (confirmarAvisos: boolean) => fazer(async () => {
    await salvar()
    await pedir(esquemaManuscrito, 'POST', `/api/manuscritos/${id}/versoes`, { resumoMudancas: resumo, confirmarAvisos })
    esquecerResumo(id)
    void navegar(`/m/${id}`, { state: { aviso: 'Nova versão enviada. O editor foi avisado e a revisão recomeça.' } })
  })
  return (
    <div className="space-y-3">
      {salvoEm && <p role="status" className="text-sm text-muted-foreground">Carta guardada às {horaCurta(salvoEm)}</p>}
      {erro && <ErroForm mensagens={erro} />}
      {confirmar ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <p>Enviar mesmo assim? Os avisos ficam registrados na linha do tempo.</p>
          <div className="flex gap-2">
            <Button disabled={ocupado} onClick={() => void enviar(true)}>Enviar com os avisos</Button>
            <Button variant="outline" onClick={() => setConfirmar(false)}>Voltar e corrigir</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={ocupado} onClick={() => void fazer(salvar)}>Guardar a carta</Button>
          <Button disabled={ocupado} onClick={() => (avisos > 0 ? setConfirmar(true) : void enviar(false))}>Enviar a nova versão</Button>
        </div>
      )}
    </div>
  )
}
