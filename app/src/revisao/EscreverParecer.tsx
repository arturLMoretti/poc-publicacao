// Parecer do revisor (RF-010, RF-011; FL-008): o texto da versão em revisão ao lado do formulário. Selecionar um
// trecho preenche o ponto com a seção e o trecho. Quando a revista tem roteiro (RF-026; FL-012), o que verificar
// em cada seção aparece ao lado dela. O rascunho é guardado ao sair de cada campo, ou neste aparelho quando falta
// conexão (rascunhoParecer.ts); entregar pede confirmação, porque depois disso o parecer não muda.
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { versao as esquemaVersao, type Versao } from '@poc/compartilhado/manuscritos.ts'
import { meuParecerConferido as meuParecer, type MeuParecerConferido as MeuParecer } from '@poc/compartilhado/carta.ts'
import { ponto as esquemaPonto, type OrientacaoSecao, type Recomendacao } from '@poc/compartilhado/revisao.ts'
import { pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { ErroForm, Formulario, texto } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { CampoLongo, Escolha } from '@/revistas/campos'
import { Conferir } from '@/carta/Conferir'
import { AvisoDaNavegacao, useAvisoDaNavegacao } from '@/estados'
import { Confirmacao } from './Confirmacao'
import { ListaPontos, ParecerLido } from './ParecerLido'
import { esquecerParecer, useRascunhoParecer, type Campos } from './rascunhoParecer'
import { horaCurta, opcoesRecomendacao, opcoesSecao, opcoesTipo } from './textos'

export function EscreverParecer() {
  const { id = '' } = useParams()
  const aviso = useAvisoDaNavegacao()
  const { itens: p, erro, carregar } = useLista(meuParecer, `/api/manuscritos/${encodeURIComponent(id)}/parecer`)
  if (!p) return <EstadoDaLista erro={erro} carregando />
  return (
    <section aria-labelledby="titulo-parecer" className="space-y-4">
      <AvisoDaNavegacao aviso={aviso} />
      <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <h1 id="titulo-parecer" className="text-xl font-semibold">Parecer · {p.manuscrito.titulo}</h1>
      <p className="text-sm text-muted-foreground">
        Você é o Revisor {p.numeroRevisor} da V{p.versao}{p.prazoParecerEm ? ` · entrega até ${dataCurta(p.prazoParecerEm)}` : ''}
      </p>
      {p.situacao === 'entregue' ? <Entregue parecer={p} /> : <Escrita parecer={p} recarregar={carregar} />}
    </section>
  )
}

function Entregue({ parecer: p }: { parecer: MeuParecer }) {
  return (
    <div className="space-y-2">
      <p role="status">Parecer entregue em {p.entregueEm ? dataCurta(p.entregueEm) : ''}. Ele não pode mais ser alterado.</p>
      <ParecerLido parecer={{ ...p, atendimentos: marcasDe(p) }} nota={p.notaEditor} />
    </div>
  )
}

// As marcas da conferência, como o editor e o autor as leem no parecer liberado.
const marcasDe = (p: MeuParecer) => p.conferencia?.pontos.flatMap((pt) => (pt.marca ? [{ rotulo: pt.rotulo, marca: pt.marca }] : [])) ?? []

type Trecho = { secao: string; trecho: string }

function Escrita({ parecer, recarregar }: { parecer: MeuParecer; recarregar: () => Promise<void> }) {
  const { itens: v } = useLista(esquemaVersao, `/api/manuscritos/${parecer.manuscrito.id}/versoes/${parecer.versao}`)
  const [trecho, setTrecho] = useState<Trecho>({ secao: 'introducao', trecho: '' })
  return (
    <div className="space-y-6">
      {parecer.conferencia && <Conferir id={parecer.manuscrito.id} versao={parecer.versao} conferencia={parecer.conferencia} recarregar={recarregar} />}
      {v && <TextoDaVersao versao={v} roteiro={parecer.roteiro} aoSelecionar={setTrecho} />}
      <section aria-labelledby="titulo-pontos" className="space-y-3">
        <h2 id="titulo-pontos" className="font-medium">Pontos no texto</h2>
        <ListaPontos pontos={parecer.pontos} acao={(pt) => <TirarPonto id={parecer.manuscrito.id} numero={pt.numero} rotulo={pt.rotulo} aoTirar={recarregar} />} />
        <FormPonto key={`${trecho.secao}-${trecho.trecho}`} id={parecer.manuscrito.id} inicial={trecho} aoCriar={recarregar} />
      </section>
      <CamposParecer parecer={parecer} aoEntregar={recarregar} />
    </div>
  )
}

// Seleção dentro de uma seção vira o trecho do próximo ponto. O roteiro da seção, se houver, fica ao lado.
function TextoDaVersao({ versao, roteiro, aoSelecionar }: { versao: Versao; roteiro: OrientacaoSecao[]; aoSelecionar: (t: Trecho) => void }) {
  return (
    <article aria-label={`Texto da V${versao.numero}`} className="space-y-3 rounded-lg border border-border p-3">
      <p className="text-sm text-muted-foreground">Selecione um trecho e use o botão da seção para comentar.</p>
      {versao.secoes.map((s) => {
        const orientacao = roteiro.find((o) => o.secao === s.chave)?.orientacao
        return (
          <section key={s.chave} aria-label={s.titulo} className={orientacao ? 'grid gap-3 md:grid-cols-[2fr_1fr]' : undefined}>
            <div>
              <h2 className="font-medium">{s.titulo}</h2>
              <p className="whitespace-pre-line">{s.texto}</p>
              <Button
                size="sm"
                variant="outline"
                // Sem tirar o foco do texto, a seleção continua lá quando o clique chega.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => aoSelecionar({ secao: s.chave, trecho: window.getSelection()?.toString().trim() ?? '' })}
              >
                Comentar o trecho selecionado em {s.titulo}
              </Button>
            </div>
            {orientacao && (
              <aside aria-label={`O que verificar em ${s.titulo}`} className="rounded-lg bg-muted p-3 text-sm">
                <p className="font-medium">O que verificar</p>
                <p className="whitespace-pre-line">{orientacao}</p>
              </aside>
            )}
          </section>
        )
      })}
    </article>
  )
}

function FormPonto({ id, inicial, aoCriar }: { id: string; inicial: Trecho; aoCriar: () => Promise<void> }) {
  return (
    <Formulario
      botao="Adicionar ponto"
      aoEnviar={async (dados) => {
        await pedir(esquemaPonto, 'POST', `/api/manuscritos/${id}/pontos`, {
          tipo: texto(dados, 'tipo'), secao: texto(dados, 'secao'), trecho: texto(dados, 'trecho'), texto: texto(dados, 'texto'),
        })
        await aoCriar()
      }}
    >
      <Escolha label="Tipo do ponto" name="tipo" defaultValue="maior" opcoes={opcoesTipo} />
      <Escolha label="Seção" name="secao" defaultValue={inicial.secao} opcoes={opcoesSecao} />
      <CampoLongo label="Trecho" name="trecho" defaultValue={inicial.trecho} maxLength={2000} />
      <CampoLongo label="Comentário" name="texto" maxLength={5000} />
    </Formulario>
  )
}

function TirarPonto({ id, numero, rotulo, aoTirar }: { id: string; numero: number; rotulo: string; aoTirar: () => Promise<void> }) {
  return (
    <Button size="sm" variant="outline" aria-label={`Tirar o ponto ${rotulo}`} onClick={() => void pedir(semCorpo, 'DELETE', `/api/manuscritos/${id}/pontos/${numero}`).then(aoTirar)}>
      Tirar
    </Button>
  )
}

type CampoTexto = Exclude<keyof Campos, 'recomendacao'>

const CAMPOS_TEXTO: { campo: CampoTexto; rotulo: string; maximo: number }[] = [
  { campo: 'resumoTrabalho', rotulo: 'Resumo do trabalho', maximo: 5000 },
  { campo: 'pontosMaiores', rotulo: 'Pontos maiores', maximo: 10000 },
  { campo: 'pontosMenores', rotulo: 'Pontos menores', maximo: 10000 },
  { campo: 'pontosFortes', rotulo: 'Pontos fortes', maximo: 5000 },
  { campo: 'notaEditor', rotulo: 'Nota confidencial ao editor (o autor não vê)', maximo: 5000 },
]

const SEM_RECOMENDACAO = [{ valor: '', nome: 'Escolha depois' }, ...opcoesRecomendacao]

function CamposParecer({ parecer, aoEntregar }: { parecer: MeuParecer; aoEntregar: () => Promise<void> }) {
  const { campos, setCampos, salvar, salvoEm, noAparelho, erro, conectado } = useRascunhoParecer(parecer)
  const mudar = (campo: keyof Campos, valor: string) => setCampos({ ...campos, [campo]: valor || null })
  return (
    <section aria-labelledby="titulo-campos" className="space-y-3">
      <h2 id="titulo-campos" className="font-medium">Parecer</h2>
      {CAMPOS_TEXTO.map(({ campo, rotulo, maximo }) => (
        // eslint-disable-next-line security/detect-object-injection -- campo vem da lista fixa CAMPOS_TEXTO
        <CampoLongo key={campo} label={rotulo} rows={4} maxLength={maximo} value={campos[campo] ?? ''} onChange={(e) => mudar(campo, e.target.value)} onBlur={() => void salvar(campos).catch(() => undefined)} />
      ))}
      <Escolha
        label="Recomendação"
        name="recomendacao"
        value={campos.recomendacao ?? ''}
        opcoes={SEM_RECOMENDACAO}
        onChange={(e) => {
          const novos = { ...campos, recomendacao: (e.target.value || null) as Recomendacao | null }
          setCampos(novos)
          void salvar(novos).catch(() => undefined)
        }}
      />
      <LinhaSalvo noAparelho={noAparelho} salvoEm={salvoEm} />
      {erro && <ErroForm mensagens={erro} />}
      <Entregar id={parecer.manuscrito.id} conectado={conectado} antes={() => salvar(campos)} depois={aoEntregar} />
    </section>
  )
}

function LinhaSalvo({ noAparelho, salvoEm }: { noAparelho: boolean; salvoEm: string | null }) {
  if (noAparelho) return <p role="status" className="text-sm text-muted-foreground">Salvo neste aparelho. Enviamos quando a conexão voltar.</p>
  return salvoEm ? <p role="status" className="text-sm text-muted-foreground">Salvo às {horaCurta(salvoEm)}</p> : null
}

interface PropsEntregar {
  id: string
  conectado: boolean
  antes: () => Promise<void>
  depois: () => Promise<void>
}

// Entregar muda a etapa, por isso fica desabilitado sem conexão (estados comuns dos fluxos).
function Entregar({ id, conectado, antes, depois }: PropsEntregar) {
  const [confirmar, setConfirmar] = useState(false)
  if (!confirmar) return <Button disabled={!conectado} onClick={() => setConfirmar(true)}>Entregar o parecer</Button>
  return (
    <Confirmacao
      pergunta="Depois de entregue, o parecer não muda. O editor recebe agora."
      botao="Confirmar a entrega"
      falha="Não conseguimos entregar. Seu rascunho está guardado; tente de novo."
      aoConfirmar={async () => {
        await antes()
        await pedir(meuParecer, 'POST', `/api/manuscritos/${id}/parecer/entregar`)
        esquecerParecer(id)
        await depois()
      }}
      aoVoltar={() => setConfirmar(false)}
    />
  )
}
