// Manuscrito (FL-002): etapa atual com quem está e o prazo, a linha do tempo do papel de quem abre e as versões
// fixas. O editor tria, convida e decide daqui (FL-006, FL-007); o revisor abre o parecer; autor e editor leem
// os pareceres depois da decisão (RF-012). Na revisão pelo autor, ele prepara a nova versão e a carta (RF-013); com
// duas versões ou mais, todos comparam as versões e leem as cartas de resposta (RF-004, RF-027). Depois de publicado,
// o editor corrige ou retrata, autor e editor abrem a retirada e o autor gera o cartão de divulgação (RF-023, RF-025,
// RF-033).
import { Link, useLocation, useParams } from 'react-router'
import { manuscrito as esquemaManuscrito, type Manuscrito } from '@poc/compartilhado/manuscritos.ts'
import { caminhoDoRegistro, codigoDe } from '@poc/compartilhado/publicacoes.ts'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { PerguntaTransparencia } from '@/metricas/PerguntaTransparencia'
import { AcoesEditor } from '@/revisao/AcoesEditor'
import { Pareceres } from '@/revisao/Pareceres'
import { caminhoDoManuscrito, SeloAtraso } from './MeusManuscritos'
import { dataDia, linhaDaEtapa, rotuloEvento, rotuloPapel } from './textos'

function avisoDaNavegacao(estado: unknown): string | null {
  return typeof estado === 'object' && estado !== null && 'aviso' in estado && typeof estado.aviso === 'string' ? estado.aviso : null
}

export function PaginaManuscrito() {
  const { id = '' } = useParams()
  const aviso = avisoDaNavegacao(useLocation().state)
  const { itens: m, erro, carregar } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  if (!m) return <EstadoDaLista erro={erro} carregando />
  return (
    <section aria-labelledby="titulo-manuscrito" className="space-y-4">
      {aviso && <p role="status" className="rounded-lg border border-border p-3">{aviso}</p>}
      <div className="space-y-1">
        <h1 id="titulo-manuscrito" className="text-xl font-semibold">{m.titulo}</h1>
        <p className="text-muted-foreground">{m.revista.nome}</p>
        <p>{linhaDaEtapa(m, m.meuPapel === 'autor')}</p>
        <SeloAtraso manuscrito={m} />
        <LinhaRegistro sufixo={m.registro} />
      </div>
      {m.etapa === 'rascunho' ? (
        <Link to={caminhoDoManuscrito(m)} className="underline">Continuar o rascunho</Link>
      ) : (
        <>
          {m.meuPapel === 'editor' && <AcoesEditor m={m} recarregar={carregar} />}
          {m.meuPapel === 'revisor' && <Link to={`/m/${m.id}/parecer`} className="underline">Abrir meu parecer</Link>}
          {m.meuPapel === 'autor' && m.etapa === 'revisao_autor' && (
            <Link to={`/m/${m.id}/reenviar`} className="underline">Preparar a nova versão e a carta de resposta</Link>
          )}
          {m.versoes.length > 1 && <LinksDaSegundaRodada id={m.id} />}
          <PerguntaTransparencia m={m} />
          <AcoesDaPublicacao m={m} />
          <Abas m={m} />
        </>
      )}
    </section>
  )
}

// Depois de publicado, o registro e o link para a página pública, aberta a qualquer pessoa (RF-020).
function LinhaRegistro({ sufixo }: { sufixo: string | null }) {
  if (!sufixo) return null
  return (
    <p>
      Registro {codigoDe(sufixo)} · <a href={caminhoDoRegistro(sufixo)} className="underline">página pública</a>
    </p>
  )
}

// Depois de publicado (RF-023, RF-025, RF-033): o editor corrige ou retrata; autor e editor abrem o pedido de
// retirada; o autor gera o cartão de divulgação.
function AcoesDaPublicacao({ m }: { m: Manuscrito }) {
  if (!m.registro || (m.meuPapel !== 'editor' && m.meuPapel !== 'autor')) return null
  return (
    <div className="flex flex-wrap gap-4">
      {m.meuPapel === 'editor' && <Link to={`/m/${m.id}/corrigir`} className="underline">Corrigir a publicação</Link>}
      {m.meuPapel === 'editor' && <Link to={`/m/${m.id}/retratar`} className="underline">Retratar</Link>}
      <Link to={`/m/${m.id}/retirada`} className="underline">{m.meuPapel === 'editor' ? 'Pedido de retirada' : 'Retirada'}</Link>
      {m.meuPapel === 'autor' && <Link to={`/m/${m.id}/cartao`} className="underline">Cartão de divulgação</Link>}
    </div>
  )
}

function LinksDaSegundaRodada({ id }: { id: string }) {
  return (
    <div className="flex flex-wrap gap-4">
      <Link to={`/m/${id}/comparar`} className="underline">Comparar versões</Link>
      <Link to={`/m/${id}/cartas`} className="underline">Cartas de resposta</Link>
    </div>
  )
}

function Abas({ m }: { m: Manuscrito }) {
  return (
    <Tabs defaultValue="linha">
      <TabsList>
        <TabsTrigger value="linha">Linha do tempo</TabsTrigger>
        <TabsTrigger value="versoes">Versões</TabsTrigger>
        {m.meuPapel !== 'revisor' && <TabsTrigger value="pareceres">Pareceres</TabsTrigger>}
      </TabsList>
      <TabsContent value="linha">
        <ol className="space-y-3">
          {m.eventos.map((e) => (
            <li key={e.id}>
              <p className="font-medium">{rotuloEvento(e)}</p>
              <p className="text-sm text-muted-foreground">{dataDia(e.em)} · {rotuloPapel(e)}</p>
              {e.motivo && <p className="text-sm">{e.motivo}</p>}
            </li>
          ))}
        </ol>
      </TabsContent>
      <TabsContent value="versoes">
        <ul className="space-y-2">
          {m.versoes.map((v) => (
            <li key={v.numero}>
              <Link to={`/m/${m.id}/versoes/${v.numero}`} className="underline-offset-4 hover:underline">V{v.numero}</Link>
              <span className="text-sm text-muted-foreground"> · enviada em {dataDia(v.criadaEm)}</span>
            </li>
          ))}
        </ul>
      </TabsContent>
      {m.meuPapel !== 'revisor' && (
        <TabsContent value="pareceres">
          <Pareceres id={m.id} />
        </TabsContent>
      )}
    </Tabs>
  )
}
