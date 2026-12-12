// Novo manuscrito, passo 1 (FL-001): continuar um rascunho desta revista ou começar do zero.
// O rascunho é o próprio manuscrito na etapa Rascunho (decisão D do plano), guardado em Meus manuscritos.
import { z } from 'zod'
import { Link, useNavigate, useParams } from 'react-router'
import { manuscrito, manuscritoResumo } from '@poc/compartilhado/manuscritos.ts'
import { revista as esquemaRevista } from '@poc/compartilhado/revistas.ts'
import { pedir } from '@/api'
import { Campo, ErroForm, Formulario, texto } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { dataDia } from './textos'

const lista = z.array(manuscritoResumo)

export function Submeter() {
  const { sigla = '' } = useParams()
  const navegar = useNavigate()
  const { itens: revista, erro } = useLista(esquemaRevista, `/api/revistas/${encodeURIComponent(sigla)}`)
  const { itens: meus } = useLista(lista, '/api/manuscritos')
  if (!revista) return <EstadoDaLista erro={erro} carregando />
  if (revista.situacao !== 'ativa') return <ErroForm mensagens={['Esta revista não recebe novas submissões.']} />
  const rascunhos = (meus ?? []).filter((m) => m.etapa === 'rascunho' && m.revista.sigla === revista.sigla)

  async function comecar(dados: FormData) {
    const novo = await pedir(manuscrito, 'POST', '/api/manuscritos', { sigla: revista?.sigla, titulo: texto(dados, 'titulo') })
    await navegar(`/r/${encodeURIComponent(sigla)}/submeter/${novo.id}`)
  }

  return (
    <section aria-labelledby="titulo-submeter" className="space-y-6">
      <div>
        <h1 id="titulo-submeter" className="text-xl font-semibold">Submeter manuscrito</h1>
        <p className="text-muted-foreground">{revista.nome}</p>
      </div>
      {rascunhos.length > 0 && (
        <div className="space-y-2">
          <h2 className="font-medium">Continuar um rascunho</h2>
          <ul className="divide-y divide-border">
            {rascunhos.map((m) => (
              <li key={m.id} className="py-2">
                <Link to={`/r/${encodeURIComponent(revista.sigla)}/submeter/${m.id}`} className="underline-offset-4 hover:underline">
                  {m.titulo}
                </Link>
                <span className="text-sm text-muted-foreground"> · salvo em {dataDia(m.atualizadoEm)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2">
        <h2 className="font-medium">Começar do zero</h2>
        <Formulario botao="Começar" aoEnviar={comecar}>
          <Campo label="Título" name="titulo" required maxLength={300} />
        </Formulario>
      </div>
    </section>
  )
}
