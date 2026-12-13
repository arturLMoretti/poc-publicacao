// Passos 2 a 4 da submissão (FL-001): texto em seções, dados de publicação com os autores, e conferência com o
// aviso de dados públicos (RF-002). Cada passo recebe o formulário inteiro e devolve a mudança.
import { useId } from 'react'
import { faltasParaEnviar, MAX_RESUMO_SIMPLES, type RascunhoSalvo } from '@poc/compartilhado/manuscritos.ts'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Campo, ErroForm } from '@/conta/Formulario'
import { CampoLongo, Escolha, nomeLicenca, opcoesLicenca } from '@/revistas/campos'

export type FormRascunho = RascunhoSalvo & { palavrasTexto: string }
type Autor = RascunhoSalvo['autores'][number]
type Mudar = (mudanca: Partial<FormRascunho>) => void

export const palavrasDe = (t: string) => t.split(',').map((p) => p.trim()).filter(Boolean)

// Os campos do texto e da descrição servem também à nova versão da segunda rodada, que não mexe em autores e licença.
type CamposTexto = Pick<FormRascunho, 'titulo' | 'secoes'>
type CamposDescricao = Pick<FormRascunho, 'resumo' | 'palavrasTexto' | 'declaracaoConflito' | 'resumoSimples'>

export function PassoTexto({ form, mudar }: { form: CamposTexto; mudar: (m: Partial<CamposTexto>) => void }) {
  const mudarSecao = (chave: string, texto: string) => mudar({ secoes: form.secoes.map((s) => (s.chave === chave ? { ...s, texto } : s)) })
  return (
    <div className="space-y-4">
      <Campo label="Título" value={form.titulo} maxLength={300} onChange={(e) => mudar({ titulo: e.target.value })} />
      {form.secoes.map((s) => (
        <CampoLongo key={s.chave} label={s.titulo} rows={6} value={s.texto} onChange={(e) => mudarSecao(s.chave, e.target.value)} />
      ))}
    </div>
  )
}

export function CamposDoResumo({ form, mudar }: { form: CamposDescricao; mudar: (m: Partial<CamposDescricao>) => void }) {
  return (
    <>
      <CampoLongo label="Resumo" rows={5} value={form.resumo ?? ''} onChange={(e) => mudar({ resumo: e.target.value })} />
      <Campo
        label="Palavras-chave"
        descricao="De 3 a 6, separadas por vírgula."
        value={form.palavrasTexto}
        onChange={(e) => mudar({ palavrasTexto: e.target.value })}
      />
    </>
  )
}

export function CamposFinais({ form, mudar }: { form: CamposDescricao; mudar: (m: Partial<CamposDescricao>) => void }) {
  return (
    <>
      <CampoLongo
        label="Declaração de conflito de interesses"
        value={form.declaracaoConflito ?? ''}
        onChange={(e) => mudar({ declaracaoConflito: e.target.value })}
      />
      <CampoLongo
        label="Resumo em linguagem simples"
        rows={4}
        value={form.resumoSimples ?? ''}
        onChange={(e) => mudar({ resumoSimples: e.target.value })}
      />
      <p className="text-sm text-muted-foreground">
        {(form.resumoSimples ?? '').length} de {MAX_RESUMO_SIMPLES} caracteres. Escreva para quem não é da área.
      </p>
    </>
  )
}

export function PassoDados({ form, mudar }: { form: FormRascunho; mudar: Mudar }) {
  return (
    <div className="space-y-4">
      <CamposDoResumo form={form} mudar={mudar} />
      <Autores autores={form.autores} mudar={(autores) => mudar({ autores })} />
      <Escolha label="Licença" opcoes={opcoesLicenca} value={form.licenca} onChange={(e) => mudar({ licenca: e.target.value })} />
      <CamposFinais form={form} mudar={mudar} />
    </div>
  )
}

const AUTOR_NOVO: Autor = { nome: '', afiliacao: '', orcid: '', eu: false }

// Troca o autor de lugar com o de cima.
function subir<T>(lista: T[], i: number): T[] {
  return lista.map((x, k) => {
    if (k === i - 1) return lista.at(i) as T
    if (k === i) return lista.at(i - 1) as T
    return x
  })
}

// Autores na ordem de autoria. Quem submete é o autor correspondente, ligado à própria conta.
function Autores({ autores, mudar }: { autores: Autor[]; mudar: (autores: Autor[]) => void }) {
  const mudarUm = (i: number, mudanca: Partial<Autor>) => mudar(autores.map((a, k) => (k === i ? { ...a, ...mudanca } : a)))
  return (
    <fieldset className="space-y-3">
      <legend className="font-medium">Autores, na ordem de autoria</legend>
      {autores.map((a, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-3">
          <p className="text-sm text-muted-foreground">{a.eu ? `Autor ${i + 1}: você, autor correspondente` : `Autor ${i + 1}`}</p>
          <Campo label={`Nome do autor ${i + 1}`} value={a.nome} onChange={(e) => mudarUm(i, { nome: e.target.value })} />
          <Campo label={`Afiliação do autor ${i + 1}`} value={a.afiliacao ?? ''} onChange={(e) => mudarUm(i, { afiliacao: e.target.value })} />
          <Campo
            label={`ORCID do autor ${i + 1} (opcional)`}
            placeholder="0000-0000-0000-0000"
            value={a.orcid ?? ''}
            onChange={(e) => mudarUm(i, { orcid: e.target.value })}
          />
          <div className="flex gap-2">
            {i > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => mudar(subir(autores, i))}>
                Subir autor {i + 1}
              </Button>
            )}
            {!a.eu && (
              <Button type="button" variant="outline" size="sm" onClick={() => mudar(autores.filter((_, k) => k !== i))}>
                Remover autor {i + 1}
              </Button>
            )}
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => mudar([...autores, AUTOR_NOVO])}>
        Adicionar autor
      </Button>
    </fieldset>
  )
}

export const AVISO_DADOS_PUBLICOS =
  'Se este artigo for publicado, o nome, a afiliação e o ORCID de todos os autores ficam públicos e permanentes, abertos a qualquer pessoa e a buscadores.'

export function PassoConferir({ form, ciente, marcar }: { form: FormRascunho; ciente: boolean; marcar: (v: boolean) => void }) {
  const id = useId()
  const faltas = faltasParaEnviar({ ...form, palavrasChave: palavrasDe(form.palavrasTexto) })
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Título</dt>
        <dd>{form.titulo}</dd>
        <dt className="text-muted-foreground">Autores</dt>
        <dd>{form.autores.map((a) => a.nome).join(', ')}</dd>
        <dt className="text-muted-foreground">Palavras-chave</dt>
        <dd>{palavrasDe(form.palavrasTexto).join(', ')}</dd>
        <dt className="text-muted-foreground">Licença</dt>
        <dd>{nomeLicenca(form.licenca)}</dd>
      </dl>
      {faltas.length > 0 && <ErroForm mensagens={faltas} />}
      <p className="rounded-lg border border-border p-3">{AVISO_DADOS_PUBLICOS}</p>
      <Field orientation="horizontal">
        <input id={id} type="checkbox" checked={ciente} onChange={(e) => marcar(e.target.checked)} className="size-4" />
        <FieldLabel htmlFor={id}>Li o aviso e os coautores concordam com a publicação desses dados.</FieldLabel>
      </Field>
    </div>
  )
}
