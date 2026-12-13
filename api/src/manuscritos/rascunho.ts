// Rascunho do manuscrito (FL-001, passos 1 a 3; decisão D do plano): nasce na revista escolhida, guarda o texto
// em seções, os dados de publicação e os autores, e muda livremente até o envio (RF-003).
import type { z } from 'zod'
import { MODELO_SECOES, type pedidoNovoManuscrito, type Rascunho, type RascunhoSalvo } from '@poc/compartilhado/manuscritos.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoAutor, type LinhaManuscrito } from './acesso.ts'

type Leitor = Banco | Transacao

export const revistaEncerrada = () =>
  new ErroApi('conflito', [{ campo: 'revista', mensagem: 'Esta revista não recebe novas submissões.' }])

// As seções sempre na ordem do modelo, com texto vazio onde a pessoa ainda não escreveu.
export function secoesDoModelo(textos: { chave: string; texto: string }[]) {
  return MODELO_SECOES.map((m) => ({
    chave: m.chave,
    titulo: m.titulo,
    texto: textos.findLast((t) => t.chave === m.chave)?.texto ?? '',
  }))
}

export function secoesGravadas(json: unknown) {
  const lista = Array.isArray(json) ? json : []
  return secoesDoModelo(
    lista.flatMap((s: unknown) =>
      typeof s === 'object' && s !== null && 'chave' in s && 'texto' in s && typeof s.chave === 'string' && typeof s.texto === 'string'
        ? [{ chave: s.chave, texto: s.texto }]
        : [],
    ),
  )
}

export async function criarRascunho(trx: Transacao, usuario: Usuario, pedido: z.output<typeof pedidoNovoManuscrito>) {
  const revista = await trx
    .selectFrom('revistas')
    .select(['id', 'situacao', 'licenca_padrao'])
    .where('sigla', '=', pedido.sigla)
    .executeTakeFirst()
  if (!revista) throw new ErroApi('sem_acesso')
  if (revista.situacao !== 'ativa') throw revistaEncerrada()
  const { id } = await trx
    .insertInto('manuscritos')
    .values({
      revista_id: revista.id,
      criado_por: usuario.id,
      titulo: pedido.titulo,
      licenca: revista.licenca_padrao,
      palavras_chave: [],
      texto_em_edicao: JSON.stringify(secoesDoModelo([])),
    })
    .returning('id')
    .executeTakeFirstOrThrow()
  await trx.insertInto('acesso').values({ manuscrito_id: id, usuario_id: usuario.id, papel: 'autor', concedido_por: usuario.id }).execute()
  await trx
    .insertInto('autores_manuscrito')
    .values({ manuscrito_id: id, ordem: 1, usuario_id: usuario.id, nome: usuario.nome, correspondente: true })
    .execute()
  return id
}

export async function salvarRascunho(trx: Transacao, usuario: Usuario, id: string, dados: Rascunho) {
  const manuscrito = await abrirComoAutor(trx, usuario, id)
  if (manuscrito.etapa !== 'rascunho') {
    throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'Este manuscrito já foi enviado; o texto ficou fixo na versão enviada.' }])
  }
  await trx
    .updateTable('manuscritos')
    .set({
      titulo: dados.titulo,
      resumo: dados.resumo,
      palavras_chave: dados.palavrasChave,
      licenca: dados.licenca,
      declaracao_conflito_autores: dados.declaracaoConflito,
      resumo_simples: dados.resumoSimples,
      texto_em_edicao: JSON.stringify(secoesDoModelo(dados.secoes)),
      updated_at: new Date(),
    })
    .where('id', '=', id)
    .execute()
  await trx.deleteFrom('autores_manuscrito').where('manuscrito_id', '=', id).execute()
  if (dados.autores.length === 0) return
  await trx
    .insertInto('autores_manuscrito')
    .values(
      dados.autores.map((a, i) => ({
        manuscrito_id: id,
        ordem: i + 1,
        usuario_id: a.eu ? usuario.id : null,
        nome: a.nome,
        afiliacao: a.afiliacao,
        orcid: a.orcid,
        correspondente: a.eu,
      })),
    )
    .execute()
}

export async function lerRascunho(banco: Leitor, m: LinhaManuscrito): Promise<RascunhoSalvo> {
  const autores = await banco
    .selectFrom('autores_manuscrito')
    .select(['nome', 'afiliacao', 'orcid', 'usuario_id'])
    .where('manuscrito_id', '=', m.id)
    .orderBy('ordem')
    .execute()
  return {
    titulo: m.titulo,
    resumo: m.resumo,
    palavrasChave: m.palavras_chave ?? [],
    licenca: m.licenca,
    declaracaoConflito: m.declaracao_conflito_autores,
    resumoSimples: m.resumo_simples,
    secoes: secoesGravadas(m.texto_em_edicao),
    autores: autores.map((a) => ({ nome: a.nome, afiliacao: a.afiliacao, orcid: a.orcid, eu: a.usuario_id === m.criado_por })),
  }
}
