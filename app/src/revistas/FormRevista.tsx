// Criar ou mudar os dados de uma revista (RF-034, FL-014). A sigla é escolhida na criação e não muda depois,
// para os endereços /r/SIGLA continuarem valendo. Os editores da revista criada mudam em EditoresDaRevista.
import { LICENCA_PADRAO, PRAZOS_PADRAO, revista as esquemaRevista, type Revista } from '@poc/compartilhado/revistas.ts'
import type { Pessoa } from '@poc/compartilhado/contas.ts'
import { pedir } from '@/api'
import { Campo, Formulario, texto } from '@/conta/Formulario'
import { CampoLongo, Escolha, lerDadosRevista, opcoesLicenca, ROTULOS_PRAZO } from './campos'

// Valores do formulário: os da revista ao mudar, os padrões ao criar.
const NOVA = { nome: '', descricao: '', area: '', licencaPadrao: LICENCA_PADRAO, prazos: PRAZOS_PADRAO }

function iniciais(revista?: Revista) {
  if (!revista) return NOVA
  return { ...revista, descricao: revista.descricao ?? '', area: revista.area ?? '' }
}

export function FormRevista({ revista, pessoas, aoSalvar }: { revista?: Revista; pessoas: Pessoa[]; aoSalvar: (r: Revista) => void }) {
  const valores = iniciais(revista)
  async function enviar(dados: FormData) {
    const base = lerDadosRevista(dados)
    const salva = revista
      ? await pedir(esquemaRevista, 'PATCH', `/api/revistas/${revista.sigla}`, base)
      : await pedir(esquemaRevista, 'POST', '/api/revistas', { ...base, sigla: texto(dados, 'sigla'), editores: dados.getAll('editores').map(String) })
    aoSalvar(salva)
  }
  return (
    <Formulario botao={revista ? 'Salvar' : 'Criar revista'} aoEnviar={enviar}>
      <Campo required label="Nome" name="nome" defaultValue={valores.nome} />
      {revista ? (
        <p className="text-sm text-muted-foreground">Sigla {revista.sigla}. A sigla não muda depois de criada.</p>
      ) : (
        <Campo required label="Sigla" name="sigla" descricao="De 2 a 12 letras ou números, sem espaço. Não muda depois." />
      )}
      <CampoLongo label="Descrição" name="descricao" defaultValue={valores.descricao} />
      <Campo label="Área" name="area" defaultValue={valores.area} />
      <Escolha label="Licença padrão" name="licencaPadrao" defaultValue={valores.licencaPadrao} opcoes={opcoesLicenca} />
      <div className="grid grid-cols-2 gap-3">
        {ROTULOS_PRAZO.map(({ chave, rotulo }) => (
          // eslint-disable-next-line security/detect-object-injection -- chave vem da lista fixa ROTULOS_PRAZO
          <Campo key={chave} required type="number" min={1} max={365} label={rotulo} name={`prazo-${chave}`} defaultValue={valores.prazos[chave]} />
        ))}
      </div>
      {!revista && <EscolhaEditores pessoas={pessoas} />}
    </Formulario>
  )
}

function EscolhaEditores({ pessoas }: { pessoas: Pessoa[] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">Editores</legend>
      {pessoas.map((p) => (
        <label key={p.id} className="flex items-center gap-2">
          <input type="checkbox" name="editores" value={p.id} />
          {p.nome}
        </label>
      ))}
    </fieldset>
  )
}

