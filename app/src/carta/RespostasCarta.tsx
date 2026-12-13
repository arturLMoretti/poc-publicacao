// Uma resposta por ponto da rodada (RF-013): alterei (com a seção e o trecho da nova versão), discordo (com a
// explicação) ou esclareci. Os avisos das checagens ficam acima, cada um com atalho para o ponto (RF-014).
import type { AcaoResposta, Aviso, PontoDaCarta } from '@poc/compartilhado/carta.ts'
import { CampoLongo, Escolha } from '@/revistas/campos'
import { nomeSecao, opcoesSecao, rotuloTipo } from '@/revisao/textos'
import { ancoraPonto, trechoForaDaSecao, type RespostaForm, type TextoCarta } from './formCarta'
import { opcoesAcao } from './textos'

export function ListaAvisos({ avisos }: { avisos: Aviso[] }) {
  if (avisos.length === 0) return <p role="status" className="text-sm text-muted-foreground">Nenhum aviso na carta.</p>
  return (
    <section aria-labelledby="titulo-avisos" className="space-y-2 rounded-lg border border-border p-3">
      <h2 id="titulo-avisos" className="font-medium">Avisos ({avisos.length})</h2>
      <p className="text-sm text-muted-foreground">Os avisos não impedem o envio, mas ficam registrados na linha do tempo.</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {avisos.map((a) => (
          <li key={`${a.tipo}-${a.ponto ?? ''}-${a.secao ?? ''}`}>
            {a.mensagem}
            {a.ponto && <> <a href={`#${ancoraPonto(a.ponto)}`} className="underline">Ir para {a.ponto}</a></>}
          </li>
        ))}
      </ul>
    </section>
  )
}

type Props = { pontos: PontoDaCarta[]; respostas: RespostaForm[]; secoes: TextoCarta['secoes']; mudar: (r: RespostaForm) => void }

export function RespostasCarta({ pontos, respostas, secoes, mudar }: Props) {
  return (
    <section aria-labelledby="titulo-respostas" className="space-y-3">
      <h2 id="titulo-respostas" className="font-medium">Respostas aos pontos dos revisores</h2>
      <ol className="space-y-3">
        {pontos.map((p) => {
          const r = respostas.find((x) => x.ponto === p.rotulo)
          return r ? <RespostaDoPonto key={p.rotulo} ponto={p} resposta={r} secoes={secoes} mudar={mudar} /> : null
        })}
      </ol>
    </section>
  )
}

function RespostaDoPonto({ ponto: p, resposta: r, secoes, mudar }: { ponto: PontoDaCarta; resposta: RespostaForm; secoes: TextoCarta['secoes']; mudar: (r: RespostaForm) => void }) {
  const fora = trechoForaDaSecao(r, secoes)
  return (
    <li id={ancoraPonto(p.rotulo)} className="scroll-mt-4 space-y-2 rounded-lg border border-border p-3">
      <p className="font-medium">{p.rotulo} · Revisor {p.numeroRevisor} · {rotuloTipo(p.tipo)} · {nomeSecao(p.secao)}</p>
      <blockquote className="border-l-2 border-border pl-2 text-sm text-muted-foreground">“{p.trecho}”</blockquote>
      <p className="whitespace-pre-line text-sm">{p.texto}</p>
      <Escolha label={`Resposta a ${p.rotulo}`} value={r.acao} opcoes={opcoesAcao} onChange={(e) => mudar({ ...r, acao: e.target.value as AcaoResposta | '' })} />
      {r.acao === 'alterei' && (
        <>
          <Escolha label={`Seção alterada em ${p.rotulo}`} value={r.secao} opcoes={opcoesSecao} onChange={(e) => mudar({ ...r, secao: e.target.value })} />
          <CampoLongo label={`Trecho alterado em ${p.rotulo}`} maxLength={2000} value={r.trecho} onChange={(e) => mudar({ ...r, trecho: e.target.value })} />
          {fora && <p className="text-sm">Este trecho não está na seção {nomeSecao(r.secao)} da nova versão. Copie o trecho do texto acima.</p>}
        </>
      )}
      {r.acao && (
        <CampoLongo
          label={r.acao === 'discordo' ? `Por que você discorda de ${p.rotulo}` : `Comentário da resposta a ${p.rotulo}`}
          maxLength={5000}
          value={r.texto}
          onChange={(e) => mudar({ ...r, texto: e.target.value })}
        />
      )}
    </li>
  )
}
