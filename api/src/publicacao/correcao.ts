// Correção e retratação (RF-023; FL-010), feitas pelo editor da revista que não é autor.
// A correção grava a versão publicada seguinte, com a nota do que mudou; a página do registro passa a abrir a mais
// nova e mantém o acesso às anteriores. A retratação mantém a página no ar com o aviso e o motivo antes do texto.
import { sql } from 'kysely'
import { type EntradaCorrecao, secoesDoModelo } from '@poc/compartilhado/correcao.ts'
import { caminhoDoRegistro, faltasParaPublicar, mensagemFaltas } from '@poc/compartilhado/publicacoes.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import { atenderPedidosDeCorrecao } from '../conta/corrigir.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { autoresDe, registrarEvento, resumir } from '../revisao/comum.ts'
import { abrirPublicacaoComo, conflito, type LinhaPublicacao, RETIRADA_NAO_MUDA } from './acesso.ts'

const lista = (json: unknown): unknown[] => (Array.isArray(json) ? json : [])

async function versaoAtual(trx: Transacao, p: LinhaPublicacao) {
  const v = await trx.selectFrom('versoes_publicadas').selectAll().where('publicacao_id', '=', p.id).where('numero', '=', p.versao_publicada_atual).executeTakeFirstOrThrow()
  const texto = await trx.selectFrom('textos_publicados').select('secoes').where('versao_publicada_id', '=', v.id).executeTakeFirstOrThrow()
  return { ...v, secoes: lista(texto.secoes) as { chave: string; texto: string }[] }
}

type Conteudo = Pick<EntradaCorrecao, 'titulo' | 'resumo' | 'resumoSimples' | 'palavrasChave' | 'autores' | 'secoes'>

// Forma comparável do conteúdo: mesma ordem de campos, autores e seções do modelo.
const comparavel = (c: Conteudo) =>
  JSON.stringify([
    c.titulo,
    c.resumo,
    c.resumoSimples,
    c.palavrasChave,
    c.autores.map((a) => [a.nome, a.afiliacao, a.orcid, a.correspondente]),
    secoesDoModelo(c.secoes).map((s) => s.texto),
  ])

async function avisarAutoresDaPublicacao(trx: Transacao, p: LinhaPublicacao, tipo: string, texto: string) {
  for (const autor of await autoresDe(trx, p.manuscrito_id)) {
    await avisarComLink(trx, autor, { tipo, texto, link: caminhoDoRegistro(p.sufixo ?? ''), manuscrito_id: p.manuscrito_id, publicacao_id: p.id })
  }
}

export async function corrigir(trx: Transacao, usuario: Usuario, sufixo: string, e: EntradaCorrecao) {
  const { p } = await abrirPublicacaoComo(trx, usuario, sufixo, 'editor')
  if (p.situacao === 'retirada') throw conflito('publicacao', RETIRADA_NAO_MUDA)
  const atual = await versaoAtual(trx, p)
  const faltas = faltasParaPublicar({ ...e, licenca: atual.licenca })
  if (faltas.length > 0) throw new ErroApi('entrada_invalida', [{ campo: 'metadados', mensagem: mensagemFaltas(faltas) }])
  const anterior: Conteudo = {
    titulo: atual.titulo,
    resumo: atual.resumo,
    resumoSimples: atual.resumo_simples,
    palavrasChave: atual.palavras_chave ?? [],
    autores: lista(atual.autores) as EntradaCorrecao['autores'],
    secoes: atual.secoes,
  }
  if (comparavel(e) === comparavel(anterior)) throw new ErroApi('entrada_invalida', [{ campo: 'nota', mensagem: 'A correção não muda nada na versão publicada.' }])

  const numero = p.versao_publicada_atual + 1
  const vp = await trx
    .insertInto('versoes_publicadas')
    .values({
      publicacao_id: p.id,
      numero,
      versao_id: atual.versao_id,
      titulo: e.titulo,
      resumo: e.resumo,
      resumo_simples: e.resumoSimples,
      palavras_chave: e.palavrasChave,
      licenca: atual.licenca,
      autores: JSON.stringify(e.autores),
      revista_nome: atual.revista_nome,
      nota_correcao: e.nota,
      publicada_por: usuario.id,
    })
    .returning('id')
    .executeTakeFirstOrThrow()
  await trx.insertInto('textos_publicados').values({ versao_publicada_id: vp.id, secoes: JSON.stringify(secoesDoModelo(e.secoes)) }).execute()
  // Pedidos de correção de autoria (RF-030) ficam atendidos por esta versão.
  await atenderPedidosDeCorrecao(trx, usuario.id, p.id, vp.id)
  // A retratação continua valendo depois de uma correção; só a publicação normal passa a "corrigida".
  await trx
    .updateTable('publicacoes')
    .set({ versao_publicada_atual: numero, situacao: p.situacao === 'normal' ? 'corrigida' : p.situacao })
    .where('id', '=', p.id)
    .execute()
  await registrarEvento(trx, p.manuscrito_id, { tipo: 'correcao_publicada', papel: 'editor', ator: usuario.id, visivelPara: ['autor', 'editor', 'revisor'], motivo: e.nota, publicacaoId: p.id })
  await avisarAutoresDaPublicacao(trx, p, 'correcao_publicada', `'${resumir(e.titulo)}' recebeu uma correção: a versão ${numero} está publicada.`)
}

export async function retratar(trx: Transacao, usuario: Usuario, sufixo: string, motivo: string) {
  const { p } = await abrirPublicacaoComo(trx, usuario, sufixo, 'editor')
  if (p.situacao === 'retirada') throw conflito('publicacao', RETIRADA_NAO_MUDA)
  if (p.situacao === 'retratada') throw conflito('publicacao', 'Esta publicação já foi retratada.')
  await trx
    .updateTable('publicacoes')
    .set({ situacao: 'retratada', retratada_em: sql`now()`, motivo_retratacao: motivo })
    .where('id', '=', p.id)
    .execute()
  await registrarEvento(trx, p.manuscrito_id, { tipo: 'retratado', papel: 'editor', ator: usuario.id, visivelPara: ['autor', 'editor', 'revisor'], motivo, publicacaoId: p.id })
  await avisarAutoresDaPublicacao(trx, p, 'retratado', `'${resumir(p.titulo)}' foi retratada pelo editor. A página continua no ar com o aviso e o motivo.`)
}
