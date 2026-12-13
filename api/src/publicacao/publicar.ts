// Publicar e emitir o registro (RF-018, RF-019; FL-009; ADR-004). Uma transação só trava o manuscrito e a linha do
// ano em contador_registro, e cria registro, publicação, versão publicada, texto, evento e etapa Publicado. Se um
// passo falha, nada fica gravado e nenhum número é gasto: a sequência do ano não pula nem repete.
import { sql } from 'kysely'
import type { z } from 'zod'
import type { autorVersao } from '@poc/compartilhado/manuscritos.ts'
import { codigoDe, caminhoDoRegistro, faltasParaPublicar, mensagemFaltas } from '@poc/compartilhado/publicacoes.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoEditor, type LinhaManuscrito } from '../manuscritos/acesso.ts'
import { autoresDe, registrarEvento, resumir } from '../revisao/comum.ts'
import { mudarEtapa } from '../revisao/etapas.ts'
import { contar } from '../metricas/contar.ts'

type AutorVersao = z.infer<typeof autorVersao>
const lista = (json: unknown): unknown[] => (Array.isArray(json) ? json : [])

// A versão aceita é a última versão enviada: o aceite fecha a rodada dela.
async function versaoAceita(trx: Transacao, m: LinhaManuscrito) {
  const v = await trx.selectFrom('versoes').selectAll().where('manuscrito_id', '=', m.id).where('numero', '=', m.versao_atual).executeTakeFirstOrThrow()
  // A forma do JSON é a que submeter gravou (conteudoDaVersao).
  return { ...v, autores: lista(v.autores) as AutorVersao[] }
}

// O número sai da função do banco, que trava a linha do ano até o fim da transação. O ano é o de São Paulo.
async function emitirRegistro(trx: Transacao) {
  const { rows } = await sql<{ id: string; sufixo: string }>`
    SELECT id, sufixo FROM proximo_registro(extract(year FROM now() AT TIME ZONE 'America/Sao_Paulo')::integer)
  `.execute(trx)
  const registro = rows[0]
  if (!registro) throw new Error('proximo_registro não devolveu linha')
  return registro
}

export async function publicar(trx: Transacao, usuario: Usuario, id: string) {
  const m = await abrirComoEditor(trx, usuario, id)
  if (m.etapa !== 'aceito') throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'Só um manuscrito aceito pode ser publicado.' }])
  const v = await versaoAceita(trx, m)
  const faltas = faltasParaPublicar(v)
  if (faltas.length > 0) throw new ErroApi('entrada_invalida', [{ campo: 'metadados', mensagem: mensagemFaltas(faltas) }])

  const registro = await emitirRegistro(trx)
  const pub = await trx
    .insertInto('publicacoes')
    .values({ registro_id: registro.id, manuscrito_id: m.id, revista_id: m.revista_id })
    .returning('id')
    .executeTakeFirstOrThrow()
  const vp = await trx
    .insertInto('versoes_publicadas')
    .values({
      publicacao_id: pub.id,
      numero: 1,
      versao_id: v.id,
      titulo: v.titulo,
      resumo: v.resumo,
      resumo_simples: v.resumo_simples,
      palavras_chave: v.palavras_chave,
      licenca: v.licenca,
      autores: JSON.stringify(v.autores),
      revista_nome: m.revista_nome,
      publicada_por: usuario.id,
    })
    .returning('id')
    .executeTakeFirstOrThrow()
  await trx.insertInto('textos_publicados').values({ versao_publicada_id: vp.id, secoes: JSON.stringify(v.secoes) }).execute()
  await mudarEtapa(trx, m, 'publicado', null)
  await contar(trx, { tipo: 'publicacao_emitida', revistaId: m.revista_id, registroId: registro.id, detalhe: v.resumo_simples ? 'com_resumo_simples' : 'sem_resumo_simples' })
  await registrarEvento(trx, m.id, { tipo: 'publicado', papel: 'editor', ator: usuario.id, visivelPara: ['autor', 'editor', 'revisor'], versao: v.numero, publicacaoId: pub.id })
  const codigo = codigoDe(registro.sufixo)
  for (const autor of await autoresDe(trx, m.id)) {
    await avisarComLink(trx, autor, {
      tipo: 'publicado',
      texto: `'${resumir(m.titulo)}' foi publicado com o registro ${codigo}.`,
      link: caminhoDoRegistro(registro.sufixo),
      manuscrito_id: m.id,
      publicacao_id: pub.id,
    })
  }
  return registro.sufixo
}
