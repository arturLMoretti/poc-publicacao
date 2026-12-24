// O que o editor faz na página do manuscrito (RF-007, RF-008; FL-006, FL-007): abrir um submetido registra o
// recebimento; na triagem dá para recusar com motivo; da triagem à decisão, convidar e cancelar convites.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'
import type { Manuscrito } from '@poc/compartilhado/manuscritos.ts'
import { manuscrito as esquemaManuscrito } from '@poc/compartilhado/manuscritos.ts'
import { candidato, revisaoEditor, type Candidato, type ConviteEditor } from '@poc/compartilhado/revisao.ts'
import { mensagemDeErro, pedir } from '@/api'
import { Button, buttonVariants } from '@/components/ui/button'
import { Campo, ErroForm, Formulario, texto } from '@/conta/Formulario'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { CampoLongo } from '@/revistas/campos'
import { Confirmacao } from './Confirmacao'
import { rotuloAlerta, textoConviteEnviado } from './textos'

const ETAPAS_DE_CONVITE = ['triagem', 'em_revisao', 'decisao_editor']

export function AcoesEditor({ m, recarregar }: { m: Manuscrito; recarregar: () => Promise<void> }) {
  // Abrir um submetido conta como recebimento; a resposta chega depois do efeito, que não muda estado.
  useEffect(() => {
    if (m.etapa === 'submetido') void pedir(esquemaManuscrito, 'POST', `/api/manuscritos/${m.id}/triagem`, { acao: 'receber' }).then(recarregar, () => undefined)
  }, [m.etapa, m.id, recarregar])
  return (
    <div className="space-y-6">
      {m.etapa === 'triagem' && <RecusarNaTriagem id={m.id} aoRecusar={recarregar} />}
      {ETAPAS_DE_CONVITE.includes(m.etapa) && <Revisores id={m.id} aoMudar={recarregar} />}
      {(m.etapa === 'em_revisao' || m.etapa === 'decisao_editor') && (
        <Link to={`/m/${m.id}/decisao`} className={buttonVariants()}>Decidir</Link>
      )}
      {m.etapa === 'aceito' && <Link to={`/m/${m.id}/publicar`} className={buttonVariants()}>Publicar</Link>}
    </div>
  )
}

function RecusarNaTriagem({ id, aoRecusar }: { id: string; aoRecusar: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false)
  if (!aberto) return <Button variant="outline" onClick={() => setAberto(true)}>Recusar na triagem</Button>
  return (
    <section aria-labelledby="titulo-recusa" className="space-y-2">
      <h2 id="titulo-recusa" className="font-medium">Recusar na triagem</h2>
      <p className="text-sm text-muted-foreground">O autor lê o motivo. A recusa não pode ser desfeita.</p>
      <Formulario
        botao="Confirmar a recusa"
        aoEnviar={async (dados) => {
          await pedir(esquemaManuscrito, 'POST', `/api/manuscritos/${id}/triagem`, { acao: 'recusar', motivo: texto(dados, 'motivo') })
          await aoRecusar()
        }}
      >
        <CampoLongo label="Motivo da recusa" name="motivo" maxLength={500} />
      </Formulario>
    </section>
  )
}

function Revisores({ id, aoMudar }: { id: string; aoMudar: () => Promise<void> }) {
  const { itens: revisao, erro, carregar } = useLista(revisaoEditor, `/api/manuscritos/${id}/revisao`)
  const mudou = async () => {
    await carregar()
    await aoMudar()
  }
  return (
    <section aria-labelledby="titulo-revisores" className="space-y-3">
      <h2 id="titulo-revisores" className="font-medium">Revisores</h2>
      <EstadoDaLista erro={erro} carregando={!revisao} />
      {revisao?.convites.length === 0 && <p className="text-sm text-muted-foreground">Nenhum revisor convidado ainda.</p>}
      <ul className="divide-y divide-border">
        {revisao?.convites.map((c) => <ItemConvite key={c.id} convite={c} aoCancelar={mudou} />)}
      </ul>
      <BuscarCandidatos id={id} aoConvidar={mudou} />
    </section>
  )
}

const SITUACOES = new Map<ConviteEditor['situacao'], string>([
  ['pendente', 'aguardando resposta'],
  ['aceito', 'aceitou'],
  ['recusado', 'recusou'],
  ['cancelado', 'cancelado'],
])

function linhaConvite(c: ConviteEditor) {
  if (c.parecer) return `parecer entregue em ${dataCurta(c.parecer.entregueEm)}`
  if (c.situacao === 'pendente' && c.prazoAceiteEm) return `responde até ${dataCurta(c.prazoAceiteEm)}`
  if (c.situacao === 'aceito' && c.prazoParecerEm) return `parecer até ${dataCurta(c.prazoParecerEm)}`
  return null
}

function ItemConvite({ convite: c, aoCancelar }: { convite: ConviteEditor; aoCancelar: () => Promise<void> }) {
  const [confirmar, setConfirmar] = useState(false)
  const emAberto = c.situacao === 'pendente' || (c.situacao === 'aceito' && !c.parecer)
  async function cancelar() {
    await pedir(revisaoEditor, 'DELETE', `/api/revisoes/${c.id}`)
    setConfirmar(false)
    await aoCancelar()
  }
  const partes = [c.numeroRevisor ? `Revisor ${c.numeroRevisor}` : null, SITUACOES.get(c.situacao), linhaConvite(c), rotuloAlerta(c.alerta)]
  return (
    <li className="space-y-1 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate">{c.revisor.nome}</p>
          <p className="text-sm text-muted-foreground">{partes.filter(Boolean).join(' · ')}</p>
        </div>
        {emAberto && !confirmar && <Button size="sm" variant="outline" onClick={() => setConfirmar(true)} aria-label={`Cancelar o convite de ${c.revisor.nome}`}>Cancelar</Button>}
      </div>
      {c.temConflito && <p className="text-sm">Conflito declarado: {c.descricaoConflito}</p>}
      {c.motivoRecusa && <p className="text-sm">Motivo da recusa: {c.motivoRecusa}</p>}
      {emAberto && confirmar && (
        <Confirmacao
          pergunta={`Cancelar o convite de ${c.revisor.nome}? Se houver rascunho de parecer, ele é descartado.`}
          botao="Confirmar o cancelamento"
          aoConfirmar={cancelar}
          aoVoltar={() => setConfirmar(false)}
        />
      )}
    </li>
  )
}

const listaCandidatos = z.array(candidato)

function BuscarCandidatos({ id, aoConvidar }: { id: string; aoConvidar: () => Promise<void> }) {
  const [achados, setAchados] = useState<Candidato[] | null>(null)
  const [erro, setErro] = useState<string[] | null>(null)
  const [enviado, setEnviado] = useState<string | null>(null)
  async function convidar(revisorId: string) {
    setErro(null)
    setEnviado(null)
    try {
      const revisao = await pedir(revisaoEditor, 'POST', `/api/manuscritos/${id}/convites`, { revisorId })
      setAchados(null)
      setEnviado(textoConviteEnviado(revisao.convites, revisorId))
      await aoConvidar()
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }
  return (
    <div className="space-y-2">
      <Formulario
        botao="Buscar revisores"
        aoEnviar={async (dados) => setAchados(await pedir(listaCandidatos, 'GET', `/api/manuscritos/${id}/candidatos?busca=${encodeURIComponent(texto(dados, 'busca'))}`))}
      >
        <Campo label="Nome do revisor" name="busca" />
      </Formulario>
      {enviado && <p role="status" className="text-sm">{enviado}</p>}
      {achados?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum revisor da revista com esse nome.</p>}
      <ul className="divide-y divide-border">
        {achados?.map((c) => <ItemCandidato key={c.id} candidato={c} aoConvidar={convidar} />)}
      </ul>
      {erro && <ErroForm mensagens={erro} />}
    </div>
  )
}

const BLOQUEIOS = new Map([
  ['autor', 'É autor do manuscrito'],
  ['ja_convidado', 'Já convidado nesta rodada'],
])

function ItemCandidato({ candidato: c, aoConvidar }: { candidato: Candidato; aoConvidar: (id: string) => Promise<void> }) {
  const nota = [c.afiliacao, c.bloqueio ? BLOQUEIOS.get(c.bloqueio) : null, rotuloAlerta(c.alerta)].filter(Boolean).join(' · ')
  return (
    <li className="flex items-center justify-between gap-2 py-2">
      <div className="min-w-0">
        <p className="truncate">{c.nome}</p>
        {nota && <p className="text-sm text-muted-foreground">{nota}</p>}
      </div>
      <Button size="sm" disabled={c.bloqueio !== null} onClick={() => void aoConvidar(c.id)} aria-label={`Convidar ${c.nome}`}>Convidar</Button>
    </li>
  )
}
