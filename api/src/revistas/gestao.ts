// Criar, editar, encerrar e apagar revistas (RF-034, FL-014). Só o admin chega aqui.
import type { z } from 'zod'
import type { dadosRevista, pedidoCriarRevista } from '@poc/compartilhado/revistas.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { gravarEditores } from './editores.ts'
import type { RevistaTravada } from './consultas.ts'

type Dados = z.output<typeof dadosRevista>

function colunas(dados: Dados) {
  return {
    nome: dados.nome,
    descricao: dados.descricao,
    area: dados.area,
    licenca_padrao: dados.licencaPadrao,
    prazo_triagem_dias: dados.prazos.triagem,
    prazo_aceite_dias: dados.prazos.aceite,
    prazo_parecer_dias: dados.prazos.parecer,
    prazo_resposta_autor_dias: dados.prazos.respostaAutor,
  }
}

const chaveRepetida = (erro: unknown) => typeof erro === 'object' && erro !== null && 'code' in erro && erro.code === '23505'
const siglaRepetida = (sigla: string) => new ErroApi('entrada_invalida', [{ campo: 'sigla', mensagem: `Já existe uma revista com a sigla ${sigla}.` }])

export async function criarRevista(trx: Transacao, pedido: z.output<typeof pedidoCriarRevista>, adminId: string) {
  const existe = await trx.selectFrom('revistas').select('id').where('sigla', '=', pedido.sigla).executeTakeFirst()
  if (existe) throw siglaRepetida(pedido.sigla)
  // A conferência acima dá a mensagem; a chave única do banco segura dois pedidos ao mesmo tempo.
  const revista = await trx
    .insertInto('revistas')
    .values({ sigla: pedido.sigla, ...colunas(pedido) })
    .returning(['id', 'sigla', 'nome', 'situacao'])
    .executeTakeFirstOrThrow()
    .catch((erro: unknown) => {
      throw chaveRepetida(erro) ? siglaRepetida(pedido.sigla) : erro
    })
  await gravarEditores(trx, revista, { editores: pedido.editores, substitutos: [] }, adminId)
}

export async function editarRevista(trx: Transacao, revista: RevistaTravada, dados: Dados) {
  await trx.updateTable('revistas').set(colunas(dados)).where('id', '=', revista.id).execute()
}

// Encerrada, a revista para de receber submissões; os manuscritos em andamento seguem e as páginas continuam.
export async function encerrarRevista(trx: Transacao, revista: RevistaTravada) {
  if (revista.situacao === 'encerrada') return
  await trx.updateTable('revistas').set({ situacao: 'encerrada', encerrada_em: new Date() }).where('id', '=', revista.id).execute()
}

async function contar(trx: Transacao, tabela: 'publicacoes' | 'manuscritos', revistaId: string) {
  const { n } = await trx.selectFrom(tabela).select((eb) => eb.fn.countAll().as('n')).where('revista_id', '=', revistaId).executeTakeFirstOrThrow()
  return Number(n)
}

// Só apaga revista sem publicações e sem manuscritos: os registros são permanentes (RF-034).
export async function apagarRevista(trx: Transacao, revista: RevistaTravada) {
  const publicacoes = await contar(trx, 'publicacoes', revista.id)
  if (publicacoes > 0) {
    throw new ErroApi('conflito', [{
      campo: 'revista',
      mensagem: `Esta revista tem ${publicacoes} ${publicacoes === 1 ? 'publicação' : 'publicações'} e não pode ser apagada, porque os registros são permanentes. Você pode encerrá-la: ela deixa de receber submissões e as páginas continuam no ar.`,
    }])
  }
  const manuscritos = await contar(trx, 'manuscritos', revista.id)
  if (manuscritos > 0) {
    throw new ErroApi('conflito', [{
      campo: 'revista',
      mensagem: `Esta revista tem ${manuscritos} ${manuscritos === 1 ? 'manuscrito' : 'manuscritos'} e não pode ser apagada. Você pode encerrá-la: ela deixa de receber submissões e os manuscritos seguem até a decisão.`,
    }])
  }
  await trx.deleteFrom('roteiros_secao').where('revista_id', '=', revista.id).execute()
  await trx.deleteFrom('membros_revista').where('revista_id', '=', revista.id).execute()
  await trx.deleteFrom('editores_revista').where('revista_id', '=', revista.id).execute()
  await trx.deleteFrom('revistas').where('id', '=', revista.id).execute()
}
