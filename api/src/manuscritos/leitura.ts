// Leitura dos manuscritos (RF-003, RF-005, RF-006; FL-002): a lista de quem escreve, o manuscrito com a linha do
// tempo filtrada pelo papel e as versões fixas. A linha do tempo nunca leva id, nome ou e-mail de quem fez.
import { sql } from 'kysely'
import type { Manuscrito, ManuscritoResumo, Versao } from '@poc/compartilhado/manuscritos.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirManuscrito, type LinhaManuscrito, type PapelNoManuscrito } from './acesso.ts'
import { lerRascunho } from './rascunho.ts'

type Etapa = ManuscritoResumo['etapa']
type Resumivel = Pick<LinhaManuscrito, 'id' | 'titulo' | 'revista_sigla' | 'revista_nome' | 'etapa' | 'etapa_desde' | 'prazo_em' | 'versao_atual' | 'updated_at'>

function resumo(m: Resumivel): ManuscritoResumo {
  return {
    id: m.id,
    titulo: m.titulo,
    revista: { sigla: m.revista_sigla, nome: m.revista_nome },
    // O banco só aceita as etapas da lista (CHECK da migração 0004).
    etapa: m.etapa as Etapa,
    etapaDesde: m.etapa_desde.toISOString(),
    prazoEm: m.prazo_em?.toISOString() ?? null,
    versaoAtual: m.versao_atual,
    atualizadoEm: m.updated_at.toISOString(),
  }
}

// Meus manuscritos: os que a pessoa escreve, rascunhos incluídos, do mais recente para o mais antigo.
export async function listarMeus(banco: Banco, usuario: Usuario): Promise<ManuscritoResumo[]> {
  const linhas = await banco
    .selectFrom('manuscritos as m')
    .innerJoin('revistas as r', 'r.id', 'm.revista_id')
    .innerJoin('acesso as a', (j) => j.onRef('a.manuscrito_id', '=', 'm.id').on('a.papel', '=', 'autor'))
    .select(['m.id', 'm.titulo', 'm.etapa', 'm.etapa_desde', 'm.prazo_em', 'm.versao_atual', 'm.updated_at'])
    .select(['r.sigla as revista_sigla', 'r.nome as revista_nome'])
    .where('a.usuario_id', '=', usuario.id)
    .where('a.revogado_em', 'is', null)
    .where('m.deleted_at', 'is', null)
    .orderBy('m.updated_at', 'desc')
    .execute()
  return linhas.map(resumo)
}

async function eventosVisiveis(banco: Banco, manuscritoId: string, papel: PapelNoManuscrito) {
  const linhas = await banco
    .selectFrom('eventos')
    .select(['id', 'tipo', 'papel_ator', 'numero_revisor', 'versao_numero', 'rodada_numero', 'motivo', 'created_at'])
    .where('manuscrito_id', '=', manuscritoId)
    .where(sql<boolean>`${papel} = ANY(visivel_para)`)
    .orderBy('created_at')
    .orderBy('id')
    .execute()
  return linhas.map((e) => ({
    id: String(e.id),
    // O banco só aceita os tipos e papéis da lista (CHECK das migrações 0004 e 0012).
    tipo: e.tipo as Manuscrito['eventos'][number]['tipo'],
    papel: e.papel_ator as Manuscrito['eventos'][number]['papel'],
    numeroRevisor: e.numero_revisor,
    versao: e.versao_numero,
    rodada: e.rodada_numero,
    motivo: e.motivo,
    em: e.created_at.toISOString(),
  }))
}

export async function lerManuscrito(banco: Banco, usuario: Usuario, id: string): Promise<Manuscrito> {
  const { manuscrito: m, papel } = await abrirManuscrito(banco, usuario, id)
  const versoes = await banco
    .selectFrom('versoes')
    .select(['numero', 'created_at'])
    .where('manuscrito_id', '=', id)
    .orderBy('numero')
    .execute()
  return {
    ...resumo(m),
    meuPapel: papel,
    rascunho: papel === 'autor' ? await lerRascunho(banco, m) : null,
    cienciaDadosPublicosEm: m.ciencia_dados_publicos_em?.toISOString() ?? null,
    versoes: versoes.map((v) => ({ numero: v.numero, criadaEm: v.created_at.toISOString() })),
    eventos: await eventosVisiveis(banco, id, papel),
  }
}

const lista = (json: unknown): unknown[] => (Array.isArray(json) ? json : [])

export async function lerVersao(banco: Banco, usuario: Usuario, id: string, numero: number): Promise<Versao> {
  await abrirManuscrito(banco, usuario, id)
  const v = await banco.selectFrom('versoes').selectAll().where('manuscrito_id', '=', id).where('numero', '=', numero).executeTakeFirst()
  if (!v) throw new ErroApi('sem_acesso')
  return {
    numero: v.numero,
    titulo: v.titulo,
    resumo: v.resumo,
    palavrasChave: v.palavras_chave ?? [],
    licenca: v.licenca,
    declaracaoConflito: v.declaracao_conflito_autores,
    resumoSimples: v.resumo_simples,
    // A forma do JSON é a que submeter gravou; o esquema da resposta confere antes de sair.
    secoes: lista(v.secoes) as Versao['secoes'],
    autores: lista(v.autores) as Versao['autores'],
    resumoMudancas: v.resumo_mudancas,
    hashSha256: v.hash_sha256,
    criadaEm: v.created_at.toISOString(),
  }
}
