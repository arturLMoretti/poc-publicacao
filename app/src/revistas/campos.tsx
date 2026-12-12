// Peças dos formulários de revista: campo de texto longo, lista de escolha e leitura dos dados do formulário.
import { useId, type ComponentProps } from 'react'
import { licencas, type Prazos } from '@poc/compartilhado/revistas.ts'
import { Field, FieldLabel } from '@/components/ui/field'
import { texto } from '@/conta/Formulario'

const classeCaixa = 'rounded-lg border border-input bg-transparent px-2 text-base'

export function CampoLongo({ label, ...area }: { label: string } & ComponentProps<'textarea'>) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <textarea id={id} rows={3} {...area} className={`${classeCaixa} py-2`} />
    </Field>
  )
}

export function Escolha({ label, opcoes, ...select }: { label: string; opcoes: { valor: string; nome: string }[] } & ComponentProps<'select'>) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select id={id} {...select} className={`h-10 ${classeCaixa}`}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.nome}
          </option>
        ))}
      </select>
    </Field>
  )
}

export const nomeLicenca = (licenca: string) => licenca.replaceAll('-', ' ')
export const opcoesLicenca = licencas.map((l) => ({ valor: l, nome: nomeLicenca(l) }))

export const ROTULOS_PRAZO: { chave: keyof Prazos; rotulo: string }[] = [
  { chave: 'triagem', rotulo: 'Triagem (dias)' },
  { chave: 'aceite', rotulo: 'Aceite do convite de revisão (dias)' },
  { chave: 'parecer', rotulo: 'Entrega do parecer (dias)' },
  { chave: 'respostaAutor', rotulo: 'Resposta do autor (dias)' },
]

// Os dados comuns a criar e mudar a revista; a API confere cada campo e devolve o que corrigir.
export function lerDadosRevista(dados: FormData) {
  const prazos = Object.fromEntries(ROTULOS_PRAZO.map(({ chave }) => [chave, Number(texto(dados, `prazo-${chave}`))]))
  return {
    nome: texto(dados, 'nome'),
    descricao: texto(dados, 'descricao'),
    area: texto(dados, 'area'),
    licencaPadrao: texto(dados, 'licencaPadrao'),
    prazos,
  }
}
