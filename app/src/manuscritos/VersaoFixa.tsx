// Uma versão enviada, só leitura (RF-003): o texto e os dados exatamente como foram enviados.
import { Link, useParams } from 'react-router'
import { versao as esquemaVersao } from '@poc/compartilhado/manuscritos.ts'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { nomeLicenca } from '@/revistas/campos'
import { dataDia } from './textos'

export function VersaoFixa() {
  const { id = '', numero = '' } = useParams()
  const { itens: v, erro } = useLista(esquemaVersao, `/api/manuscritos/${encodeURIComponent(id)}/versoes/${encodeURIComponent(numero)}`)
  if (!v) return <EstadoDaLista erro={erro} carregando />
  return (
    <article aria-labelledby="titulo-versao" className="space-y-4">
      <Link to={`/m/${id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <p className="text-sm text-muted-foreground">V{v.numero} · enviada em {dataDia(v.criadaEm)} · não pode ser alterada</p>
      <h1 id="titulo-versao" className="text-xl font-semibold">{v.titulo}</h1>
      <ul className="text-sm">
        {v.autores.map((a) => (
          <li key={`${a.nome}-${a.afiliacao ?? ''}`}>
            {a.nome}{a.afiliacao ? ` · ${a.afiliacao}` : ''}{a.orcid ? ` · ORCID ${a.orcid}` : ''}{a.correspondente ? ' · autor correspondente' : ''}
          </li>
        ))}
      </ul>
      <Bloco titulo="Resumo" texto={v.resumo} />
      <p className="text-sm">Palavras-chave: {v.palavrasChave.join(', ')}</p>
      <Bloco titulo="Resumo em linguagem simples" texto={v.resumoSimples} />
      {v.secoes.map((s) => (
        <Bloco key={s.chave} titulo={s.titulo} texto={s.texto} />
      ))}
      <Bloco titulo="Conflito de interesses" texto={v.declaracaoConflito} />
      <p className="text-sm text-muted-foreground">Licença {nomeLicenca(v.licenca)}</p>
    </article>
  )
}

function Bloco({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto) return null
  return (
    <section>
      <h2 className="font-medium">{titulo}</h2>
      <p className="whitespace-pre-line">{texto}</p>
    </section>
  )
}
