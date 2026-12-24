// Decisão do editor (RF-012; FL-012): os pareceres lado a lado, com as notas confidenciais, e a mensagem ao autor
// já com os pontos dos revisores. Decidir com convites em aberto cancela esses convites. A decisão não volta atrás,
// por isso o envio pede confirmação com o texto do fluxo.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { manuscrito as esquemaManuscrito } from '@poc/compartilhado/manuscritos.ts'
import { revisaoEditor, type Recomendacao, type RevisaoEditor } from '@poc/compartilhado/revisao.ts'
import { pedir } from '@/api'
import { Formulario, texto } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { CampoLongo, Escolha } from '@/revistas/campos'
import { Confirmacao } from './Confirmacao'
import { ParecerLido } from './ParecerLido'
import { opcoesRecomendacao, rotuloRecomendacao } from './textos'

// Começo da mensagem: os pontos de cada revisor, para o editor ajustar.
export function mensagemInicial(r: RevisaoEditor) {
  const linhas = r.convites.flatMap((c) => c.parecer?.pontos.map((p) => `${p.rotulo}: ${p.texto}`) ?? [])
  return linhas.length > 0 ? `Pontos dos revisores:\n${linhas.join('\n')}` : ''
}

export function Decidir() {
  const { id = '' } = useParams()
  const { itens: r, erro } = useLista(revisaoEditor, `/api/manuscritos/${encodeURIComponent(id)}/revisao`)
  if (!r) return <EstadoDaLista erro={erro} carregando />
  const entregues = r.convites.filter((c) => c.parecer)
  const faltam = r.convites.filter((c) => c.situacao === 'pendente' || (c.situacao === 'aceito' && !c.parecer)).length
  return (
    <section aria-labelledby="titulo-decisao" className="space-y-4">
      <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <h1 id="titulo-decisao" className="text-xl font-semibold">Decisão da rodada {r.rodada?.numero ?? 1}</h1>
      {entregues.length === 0 && <p>Nenhum parecer entregue. Sem parecer, só é possível recusar.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {entregues.map((c) => c.parecer && <ParecerLido key={c.id} parecer={c.parecer} nota={c.parecer.notaEditor} />)}
      </div>
      {faltam > 0 && (
        <p role="status" className="rounded-lg border border-border p-3">
          Faltam {faltam} {faltam === 1 ? 'parecer' : 'pareceres'}. Decidir agora cancela os convites em aberto.
        </p>
      )}
      <FormDecisao id={id} revisao={r} semParecer={entregues.length === 0} />
    </section>
  )
}

interface Pedido {
  decisao: Recomendacao
  mensagem: string
}

function FormDecisao({ id, revisao, semParecer }: { id: string; revisao: RevisaoEditor; semParecer: boolean }) {
  const navegar = useNavigate()
  const [mensagem] = useState(() => mensagemInicial(revisao))
  const [aConfirmar, setAConfirmar] = useState<Pedido | null>(null)
  const opcoes = semParecer ? opcoesRecomendacao.filter((o) => o.valor === 'recusar') : opcoesRecomendacao
  async function enviar(pedido: Pedido) {
    await pedir(esquemaManuscrito, 'POST', `/api/manuscritos/${id}/decisao`, pedido)
    await navegar(`/m/${id}`, { state: { aviso: 'Decisão enviada. O autor já pode ler a decisão e os pareceres.' } })
  }
  return (
    <div className="space-y-3">
      <Formulario
        botao="Enviar a decisão ao autor"
        aoEnviar={async (dados) => setAConfirmar({ decisao: texto(dados, 'decisao') as Recomendacao, mensagem: texto(dados, 'mensagem') })}
      >
        <Escolha label="Decisão" name="decisao" defaultValue={opcoes[0]?.valor} opcoes={opcoes} onChange={() => setAConfirmar(null)} />
        <CampoLongo label="Mensagem ao autor" name="mensagem" rows={8} defaultValue={mensagem} maxLength={5000} onChange={() => setAConfirmar(null)} />
      </Formulario>
      {aConfirmar && (
        <Confirmacao
          pergunta={`Enviar a decisão '${rotuloRecomendacao(aConfirmar.decisao)}' ao autor? Os pareceres são liberados sem os nomes dos revisores.`}
          botao="Confirmar e enviar"
          aoConfirmar={() => enviar(aConfirmar)}
          aoVoltar={() => setAConfirmar(null)}
        />
      )}
    </div>
  )
}
