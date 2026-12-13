// Envio do manuscrito (RF-001, RF-002, RF-003; FL-001, passo 4): confere o que falta, fixa a V1 com o hash,
// passa a etapa a Submetido com o prazo de triagem, registra os eventos e avisa os editores da revista.
import { createHash } from 'node:crypto'
import { faltasParaEnviar, type RascunhoSalvo } from '@poc/compartilhado/manuscritos.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoAutor, type LinhaManuscrito } from './acesso.ts'
import { lerRascunho, revistaEncerrada } from './rascunho.ts'
import { contar } from '../metricas/contar.ts'

const DIA_MS = 24 * 60 * 60 * 1000

// Conteúdo fixo de uma versão, numa ordem de chaves sempre igual, para o hash dar o mesmo resultado sempre.
export function conteudoDaVersao(r: RascunhoSalvo, autores: { nome: string; afiliacao: string | null; orcid: string | null; correspondente: boolean }[]) {
  return {
    titulo: r.titulo,
    resumo: r.resumo,
    palavrasChave: r.palavrasChave,
    licenca: r.licenca,
    declaracaoConflito: r.declaracaoConflito,
    resumoSimples: r.resumoSimples,
    secoes: r.secoes.map((s) => ({ chave: s.chave, titulo: s.titulo, texto: s.texto })),
    autores: autores.map((a) => ({ nome: a.nome, afiliacao: a.afiliacao, orcid: a.orcid, correspondente: a.correspondente })),
  }
}

export function hashDaVersao(conteudo: ReturnType<typeof conteudoDaVersao>): string {
  return createHash('sha256').update(JSON.stringify(conteudo)).digest('hex')
}

export function conferirFaltas(rascunho: RascunhoSalvo) {
  const faltas = faltasParaEnviar(rascunho)
  if (faltas.length > 0) throw new ErroApi('entrada_invalida', faltas.map((mensagem) => ({ campo: 'manuscrito', mensagem })))
}

function conferirEnvio(m: LinhaManuscrito, rascunho: RascunhoSalvo) {
  if (m.etapa !== 'rascunho') throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'Este manuscrito já foi enviado.' }])
  if (m.revista_situacao !== 'ativa') throw revistaEncerrada()
  conferirFaltas(rascunho)
}

export interface NovaVersao {
  numero: number
  usuarioId: string
  resumoMudancas?: string | null
}

// Grava uma versão fixa a partir do texto em edição; devolve o id. A V1 sai do envio e as seguintes do reenvio (RF-013).
export async function gravarVersao(trx: Transacao, m: LinhaManuscrito, rascunho: RascunhoSalvo, nova: NovaVersao) {
  const conteudo = conteudoDaVersao(rascunho, rascunho.autores.map((a) => ({ ...a, correspondente: a.eu })))
  const { id } = await trx
    .insertInto('versoes')
    .values({
      manuscrito_id: m.id,
      numero: nova.numero,
      secoes: JSON.stringify(conteudo.secoes),
      titulo: conteudo.titulo,
      resumo: conteudo.resumo,
      palavras_chave: conteudo.palavrasChave,
      licenca: conteudo.licenca,
      declaracao_conflito_autores: conteudo.declaracaoConflito,
      resumo_simples: conteudo.resumoSimples,
      autores: JSON.stringify(conteudo.autores),
      resumo_mudancas: nova.resumoMudancas ?? null,
      hash_sha256: hashDaVersao(conteudo),
      enviada_por: nova.usuarioId,
    })
    .returning('id')
    .executeTakeFirstOrThrow()
  return id
}

async function registrarEventos(trx: Transacao, m: LinhaManuscrito, usuarioId: string, agora: Date) {
  const base = { manuscrito_id: m.id, papel_ator: 'autor', ator_id: usuarioId, versao_numero: 1, created_at: agora }
  await trx
    .insertInto('eventos')
    .values([
      { ...base, tipo: 'ciencia_dados_publicos', visivel_para: ['autor', 'editor'] },
      { ...base, tipo: 'submetido', visivel_para: ['autor', 'editor', 'revisor'] },
    ])
    .execute()
}

// Os editores da revista recebem o aviso, menos quem enviou (decisão 1). Sem outro editor, avisa os admins.
async function avisarEditores(trx: Transacao, m: LinhaManuscrito, usuarioId: string) {
  const editores = await trx
    .selectFrom('editores_revista')
    .select('usuario_id')
    .where('revista_id', '=', m.revista_id)
    .where('usuario_id', '!=', usuarioId)
    .execute()
  const semEditor = editores.length === 0
  const destino = semEditor
    ? await trx.selectFrom('usuarios').select('id as usuario_id').where('papel', '=', 'admin').where('id', '!=', usuarioId).execute()
    : editores
  const texto = semEditor
    ? `Novo manuscrito em ${m.revista_nome} sem outro editor para a triagem. Indique um editor.`
    : `Novo manuscrito em ${m.revista_nome} para triagem.`
  const link = semEditor ? `/r/${m.revista_sigla}` : `/m/${m.id}`
  for (const d of destino) await avisarComLink(trx, d.usuario_id, { tipo: 'manuscrito_submetido', texto, link, manuscrito_id: m.id })
}

export async function submeter(trx: Transacao, usuario: Usuario, id: string) {
  const m = await abrirComoAutor(trx, usuario, id)
  const rascunho = await lerRascunho(trx, m)
  conferirEnvio(m, rascunho)
  const agora = new Date()
  await gravarVersao(trx, m, rascunho, { numero: 1, usuarioId: usuario.id })
  await trx
    .updateTable('manuscritos')
    .set({
      etapa: 'submetido',
      etapa_desde: agora,
      prazo_em: new Date(agora.getTime() + m.prazo_triagem_dias * DIA_MS),
      versao_atual: 1,
      ciencia_dados_publicos_em: agora,
      updated_at: agora,
    })
    .where('id', '=', id)
    .execute()
  await registrarEventos(trx, m, usuario.id, agora)
  await avisarEditores(trx, m, usuario.id)
  await contar(trx, { tipo: 'manuscrito_submetido', revistaId: m.revista_id }, agora)
}
