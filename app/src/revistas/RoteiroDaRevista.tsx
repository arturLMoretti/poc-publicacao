// Roteiro de revisão por seção (RF-026; FL-014): o admin escreve, para cada seção do modelo de artigo, o que o
// revisor deve verificar. Seção deixada em branco sai do roteiro; sem roteiro, o revisor não vê a coluna lateral.
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { MAX_ORIENTACAO, roteiro as esquemaRoteiro } from '@poc/compartilhado/revisao.ts'
import type { Revista } from '@poc/compartilhado/revistas.ts'
import { pedir } from '@/api'
import { Formulario, texto } from '@/conta/Formulario'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { CampoLongo } from './campos'

export function RoteiroDaRevista({ revista, aoSalvar }: { revista: Revista; aoSalvar: () => void }) {
  const { itens, erro } = useLista(esquemaRoteiro, `/api/revistas/${revista.sigla}/roteiro`)
  if (!itens) return <EstadoDaLista erro={erro} carregando />
  const atual = (secao: string) => itens.find((s) => s.secao === secao)?.orientacao ?? ''
  return (
    <Formulario
      botao="Salvar roteiro"
      aoEnviar={async (dados) => {
        const secoes = MODELO_SECOES.map((s) => ({ secao: s.chave, orientacao: texto(dados, `roteiro-${s.chave}`) }))
        await pedir(esquemaRoteiro, 'PUT', `/api/revistas/${revista.sigla}/roteiro`, { secoes })
        aoSalvar()
      }}
    >
      <p className="text-sm text-muted-foreground">
        Escreva o que o revisor deve verificar em cada seção. Ele lê ao lado do texto, enquanto escreve o parecer. Deixe em branco a seção sem orientação.
      </p>
      {MODELO_SECOES.map((s) => (
        <CampoLongo key={s.chave} label={s.titulo} name={`roteiro-${s.chave}`} defaultValue={atual(s.chave)} maxLength={MAX_ORIENTACAO} />
      ))}
    </Formulario>
  )
}
