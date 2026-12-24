// Responder ao convite de revisão (RF-009; FL-007): antes de aceitar, a pessoa vê título, resumo e prazos; para
// aceitar, declara se tem ou não conflito de interesses (escolha explícita, sem opção marcada de antemão); para
// recusar, diz o motivo, que só o editor lê.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { meuConvite, type MeuConvite } from '@poc/compartilhado/revisao.ts'
import { pedir } from '@/api'
import { Button } from '@/components/ui/button'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Formulario, texto } from '@/conta/Formulario'
import { semCorpo } from '@/conta/sessao'
import { dataCurta, EstadoDaLista, useLista } from '@/gestao/lista'
import { CampoLongo } from '@/revistas/campos'

export function ResponderConvite() {
  const { cid = '' } = useParams()
  const { itens: c, erro } = useLista(meuConvite, `/api/revisoes/${encodeURIComponent(cid)}`)
  if (erro?.includes('Você não tem acesso a esta página.')) {
    return (
      <Empty className="py-16">
        <EmptyHeader>
          <EmptyTitle>Este convite não está mais disponível.</EmptyTitle>
        </EmptyHeader>
        <Link to="/revisoes" className="underline">Ver minhas revisões</Link>
      </Empty>
    )
  }
  if (!c) return <EstadoDaLista erro={erro} carregando />
  return (
    <section aria-labelledby="titulo-convite" className="space-y-4">
      <p className="text-sm text-muted-foreground">Convite de revisão · {c.revista.nome}</p>
      <h1 id="titulo-convite" className="text-xl font-semibold">{c.manuscrito.titulo}</h1>
      {c.manuscrito.resumo && <p className="whitespace-pre-line">{c.manuscrito.resumo}</p>}
      {c.situacao === 'pendente' ? <Responder convite={c} /> : <Link to={`/m/${c.manuscrito.id}/parecer`} className="underline">Abrir o parecer</Link>}
    </section>
  )
}

function Responder({ convite: c }: { convite: MeuConvite }) {
  const navegar = useNavigate()
  const [conflito, setConflito] = useState<boolean | null>(null)
  const [recusar, setRecusar] = useState(false)
  return (
    <div className="space-y-4">
      {c.prazoAceiteEm && <p className="text-sm">Responda até {dataCurta(c.prazoAceiteEm)}. Ao aceitar, o prazo do parecer começa a contar.</p>}
      <Formulario
        botao="Aceitar o convite"
        aoEnviar={async (dados) => {
          const descricao = texto(dados, 'descricaoConflito')
          // Sem escolha, temConflito não vai e a API devolve "Declare se você tem conflito de interesses."
          const aceito = await pedir(meuConvite, 'POST', `/api/revisoes/${c.id}/resposta`, { aceitar: true, temConflito: conflito ?? undefined, ...(conflito ? { descricaoConflito: descricao } : {}) })
          await navegar(`/m/${c.manuscrito.id}/parecer`, { state: { aviso: textoConviteAceito(aceito.prazoParecerEm) } })
        }}
      >
        <fieldset className="space-y-2">
          <legend className="text-sm">Declare se você tem conflito de interesses com os autores ou o tema. O editor vê essa declaração.</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="declaracao" checked={conflito === false} onChange={() => setConflito(false)} className="mt-1" />
            <span>Não tenho conflito de interesses</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="declaracao" checked={conflito === true} onChange={() => setConflito(true)} className="mt-1" />
            <span>Tenho conflito de interesses (descreva)</span>
          </label>
        </fieldset>
        {conflito && <CampoLongo label="Descreva o conflito" name="descricaoConflito" maxLength={1000} />}
      </Formulario>
      {recusar ? (
        <Formulario
          botao="Confirmar a recusa"
          aoEnviar={async (dados) => {
            await pedir(semCorpo, 'POST', `/api/revisoes/${c.id}/resposta`, { aceitar: false, motivo: texto(dados, 'motivo') })
            await navegar('/revisoes')
          }}
        >
          <CampoLongo label="Por que recusa? Só o editor lê." name="motivo" maxLength={500} />
        </Formulario>
      ) : (
        <Button variant="outline" onClick={() => setRecusar(true)}>Recusar o convite</Button>
      )}
    </div>
  )
}

// "Convite aceito. O prazo do parecer é {data}." (FL-011)
export const textoConviteAceito = (prazo: string | null) => (prazo ? `Convite aceito. O prazo do parecer é ${dataCurta(prazo)}.` : 'Convite aceito.')
