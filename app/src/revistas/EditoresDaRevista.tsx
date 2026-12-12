// Trocar os editores de uma revista (RF-034, FL-014). Se alguém que sai cuida de manuscritos em andamento,
// a API recusa e diz quem; aí aparece, para cada um, a escolha de quem assume, entre os editores marcados.
import { useState } from 'react'
import type { Pessoa } from '@poc/compartilhado/contas.ts'
import { revista as esquemaRevista, type Revista } from '@poc/compartilhado/revistas.ts'
import { ErroDaApi, pedir } from '@/api'
import { Formulario, texto } from '@/conta/Formulario'
import { Escolha } from './campos'

const PREFIXO = 'substitutos.'

// Quem sai e precisa de substituto, lido da recusa da API.
function quemPrecisaSubstituto(erro: unknown): string[] {
  if (!(erro instanceof ErroDaApi) || erro.status !== 409) return []
  return (erro.corpo.campos ?? []).filter((c) => c.campo.startsWith(PREFIXO)).map((c) => c.campo.slice(PREFIXO.length))
}

export function EditoresDaRevista({ revista, pessoas, aoSalvar }: { revista: Revista; pessoas: Pessoa[]; aoSalvar: (r: Revista) => void }) {
  const [escolhidos, setEscolhidos] = useState(() => new Set(revista.editores.map((e) => e.id)))
  const [saem, setSaem] = useState<string[]>([])
  const nomeDe = (id: string) => pessoas.find((p) => p.id === id)?.nome ?? revista.editores.find((e) => e.id === id)?.nome ?? ''
  const opcoes = [...escolhidos].map((id) => ({ valor: id, nome: nomeDe(id) }))

  function marcar(id: string, marcado: boolean) {
    const novos = new Set(escolhidos)
    if (marcado) novos.add(id)
    else novos.delete(id)
    setEscolhidos(novos)
  }

  async function enviar(dados: FormData) {
    const substitutos = saem.filter((sai) => !escolhidos.has(sai)).map((sai) => ({ sai, assume: texto(dados, `assume-${sai}`) }))
    try {
      aoSalvar(await pedir(esquemaRevista, 'PUT', `/api/revistas/${revista.sigla}/editores`, { editores: [...escolhidos], substitutos }))
    } catch (erro) {
      const faltam = quemPrecisaSubstituto(erro)
      if (faltam.length > 0) setSaem(faltam)
      throw erro
    }
  }

  return (
    <Formulario botao="Salvar editores" aoEnviar={enviar}>
      <fieldset className="space-y-2">
        <legend className="font-medium">Editores de {revista.nome}</legend>
        {pessoas.map((p) => (
          <label key={p.id} className="flex items-center gap-2">
            <input type="checkbox" checked={escolhidos.has(p.id)} onChange={(e) => marcar(p.id, e.target.checked)} />
            {p.nome}
          </label>
        ))}
      </fieldset>
      {saem
        .filter((sai) => !escolhidos.has(sai))
        .map((sai) => (
          <Escolha key={sai} label={`Quem assume os manuscritos de ${nomeDe(sai)}`} name={`assume-${sai}`} opcoes={opcoes} />
        ))}
    </Formulario>
  )
}
