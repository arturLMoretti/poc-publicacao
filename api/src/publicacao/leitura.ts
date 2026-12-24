// Leitura das publicações: lista do início, página do registro, página da revista, sitemap e metadados do
// depósito (RF-018 a RF-022, RF-028). Tudo aqui já é público pelo RF-019: título, autores com afiliação e ORCID,
// revista, data, licença e resumos. Nunca sai id de pessoa, e-mail ou dado de revisão.
import type { z } from 'zod'
import type { autorVersao, secao } from '@poc/compartilhado/manuscritos.ts'
import {
  caminhoDoRegistro,
  codigoDe,
  diaDaPublicacao,
  type MetadadosDeposito,
  type Publicacao,
  type PublicacaoResumo,
} from '@poc/compartilhado/publicacoes.ts'
import type { Banco } from '../banco.ts'

export const POR_PAGINA = 20
const lista = (json: unknown): unknown[] => (Array.isArray(json) ? json : [])

function consultaPublicacoes(banco: Banco) {
  return banco
    .selectFrom('publicacoes as p')
    .innerJoin('registros as r', 'r.id', 'p.registro_id')
    .innerJoin('revistas as rv', 'rv.id', 'p.revista_id')
    .innerJoin('versoes_publicadas as vp', (j) => j.onRef('vp.publicacao_id', '=', 'p.id').onRef('vp.numero', '=', 'p.versao_publicada_atual'))
    .select(['p.id', 'p.situacao', 'p.publicada_em', 'p.doi', 'p.versao_publicada_atual', 'r.sufixo', 'rv.sigla', 'vp.revista_nome'])
    .select(['p.retratada_em', 'p.motivo_retratacao', 'p.retirada_em', 'p.motivo_retirada'])
    .select(['vp.id as versao_publicada_id', 'vp.numero as versao_numero', 'vp.titulo', 'vp.resumo', 'vp.resumo_simples', 'vp.palavras_chave', 'vp.licenca', 'vp.autores'])
}

const CAMPOS_DA_VERSAO = ['id as versao_publicada_id', 'numero as versao_numero', 'titulo', 'resumo', 'resumo_simples', 'palavras_chave', 'licenca', 'autores'] as const

type Linha = Awaited<ReturnType<ReturnType<typeof consultaPublicacoes>['executeTakeFirstOrThrow']>>

function paraResumo(l: Linha): PublicacaoResumo {
  return {
    registro: codigoDe(l.sufixo ?? ''),
    sufixo: l.sufixo ?? '',
    titulo: l.titulo,
    // A forma do JSON é a que publicar gravou (autores da versão aceita); o esquema da resposta confere.
    autores: lista(l.autores) as z.infer<typeof autorVersao>[],
    revista: { sigla: l.sigla, nome: l.revista_nome },
    resumoSimples: l.resumo_simples,
    publicadaEm: l.publicada_em.toISOString(),
    // O banco só aceita as situações da lista (CHECK da migração 0006).
    situacao: l.situacao as PublicacaoResumo['situacao'],
  }
}

async function pagina(consulta: ReturnType<typeof consultaPublicacoes>, numero: number) {
  const linhas = await consulta
    .orderBy('p.publicada_em', 'desc')
    .orderBy('r.sufixo', 'desc')
    .limit(POR_PAGINA + 1)
    .offset((numero - 1) * POR_PAGINA)
    .execute()
  return { itens: linhas.slice(0, POR_PAGINA).map(paraResumo), proxima: linhas.length > POR_PAGINA ? numero + 1 : null }
}

// Lista do início: as publicações de todas as revistas, da mais nova para a mais antiga (decisão D do plano).
export const listarPublicacoes = (banco: Banco, numero: number) => pagina(consultaPublicacoes(banco), numero)

export async function lerRevistaPublica(banco: Banco, sigla: string) {
  return banco.selectFrom('revistas').select(['id', 'sigla', 'nome', 'descricao', 'situacao', 'encerrada_em']).where('sigla', '=', sigla).executeTakeFirst()
}

export const listarDaRevista = (banco: Banco, revistaId: string, numero: number) => pagina(consultaPublicacoes(banco).where('p.revista_id', '=', revistaId), numero)

// A versão pedida no lugar da atual (página de uma versão anterior, RF-023). A data da publicação é sempre a da primeira.
async function comVersao(banco: Banco, l: Linha, numero: number | undefined): Promise<Linha | null> {
  if (numero === undefined || numero === l.versao_numero) return l
  const v = await banco.selectFrom('versoes_publicadas').select(CAMPOS_DA_VERSAO).where('publicacao_id', '=', l.id).where('numero', '=', numero).executeTakeFirst()
  return v ? { ...l, ...v } : null
}

const ocorrencia = (em: Date | null, motivo: string | null) => (em && motivo ? { em: em.toISOString(), motivo } : null)

// Uma publicação pelo sufixo do registro, com as versões publicadas e o texto da versão atual ou da pedida.
export async function lerPublicacao(banco: Banco, sufixo: string, origem: string, numero?: number): Promise<Publicacao | null> {
  const atual = await consultaPublicacoes(banco).where('r.sufixo', '=', sufixo).executeTakeFirst()
  const l = atual ? await comVersao(banco, atual, numero) : null
  if (!l) return null
  const versoes = await banco
    .selectFrom('versoes_publicadas')
    .select(['numero', 'publicada_em', 'nota_correcao'])
    .where('publicacao_id', '=', l.id)
    .orderBy('numero')
    .execute()
  const texto = await banco.selectFrom('textos_publicados').select('secoes').where('versao_publicada_id', '=', l.versao_publicada_id).executeTakeFirst()
  return {
    ...paraResumo(l),
    versao: l.versao_numero,
    versaoAtual: l.versao_publicada_atual,
    retratacao: ocorrencia(l.retratada_em, l.motivo_retratacao),
    retirada: ocorrencia(l.retirada_em, l.motivo_retirada),
    resumo: l.resumo,
    palavrasChave: l.palavras_chave ?? [],
    licenca: l.licenca,
    doi: l.doi,
    // Sem linha em textos_publicados só depois de uma retirada aceita (RF-033).
    secoes: texto ? (lista(texto.secoes) as z.infer<typeof secao>[]) : null,
    versoes: versoes.map((v) => ({ numero: v.numero, publicadaEm: v.publicada_em.toISOString(), nota: v.nota_correcao })),
    endereco: new URL(caminhoDoRegistro(l.sufixo ?? ''), origem).toString(),
  }
}

// Todas as publicações de uma revista com o conteúdo do depósito de DOI (RF-022), da mais antiga para a mais nova.
export async function metadadosDaRevista(banco: Banco, revistaId: string, origem: string): Promise<MetadadosDeposito[]> {
  const linhas = await consultaPublicacoes(banco).where('p.revista_id', '=', revistaId).orderBy('r.sufixo').execute()
  return linhas.map((l) => {
    const { ano, mes, dia } = diaDaPublicacao(l.publicada_em.toISOString())
    const doisDigitos = (n: number) => String(n).padStart(2, '0')
    return {
      registro: codigoDe(l.sufixo ?? ''),
      sufixo: l.sufixo ?? '',
      doi: l.doi,
      titulo: l.titulo,
      autores: (lista(l.autores) as z.infer<typeof autorVersao>[]).map((a) => ({ nome: a.nome, afiliacao: a.afiliacao, orcid: a.orcid })),
      dataPublicacao: `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`,
      revista: l.revista_nome,
      licenca: l.licenca,
      resumo: l.resumo,
      palavrasChave: l.palavras_chave ?? [],
      versao: l.versao_publicada_atual,
      endereco: new URL(caminhoDoRegistro(l.sufixo ?? ''), origem).toString(),
    }
  })
}

// Endereços para o sitemap (RNF-012): cada registro e cada revista com publicação.
export async function enderecosDoSitemap(banco: Banco) {
  const registros = await banco
    .selectFrom('publicacoes as p')
    .innerJoin('registros as r', 'r.id', 'p.registro_id')
    .select(['r.sufixo', 'p.publicada_em', 'p.updated_at'])
    .orderBy('r.sufixo')
    .execute()
  const revistas = await banco
    .selectFrom('revistas as rv')
    .innerJoin('publicacoes as p', 'p.revista_id', 'rv.id')
    .select(['rv.sigla', (eb) => eb.fn.max('p.updated_at').as('ultima')])
    .groupBy('rv.sigla')
    .orderBy('rv.sigla')
    .execute()
  return { registros, revistas }
}
