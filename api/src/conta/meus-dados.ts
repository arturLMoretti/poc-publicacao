// Meus dados (RF-029; FL-017): o que a plataforma guarda do titular, numa tela. Só o próprio titular lê.
// Autorias, revisões feitas e declarações de conflito vêm do banco na hora; nada de outra pessoa além do nome do
// manuscrito e da revista.
import type { MeusDados } from '@poc/compartilhado/meus-dados.ts'
import type { Banco, Transacao } from '../banco.ts'

export type Leitor = Banco | Transacao
export const iso = (d: Date | string) => new Date(d).toISOString()
export const isoOuNulo = (d: Date | string | null) => (d === null ? null : iso(d))

async function lerPerfil(banco: Leitor, usuarioId: string) {
  const u = await banco
    .selectFrom('usuarios')
    .select(['nome', 'email', 'afiliacao', 'orcid', 'papel', 'created_at'])
    .where('id', '=', usuarioId)
    .executeTakeFirstOrThrow()
  return { nome: u.nome ?? '', email: String(u.email ?? ''), afiliacao: u.afiliacao, orcid: u.orcid, papel: u.papel === 'admin' ? ('admin' as const) : ('membro' as const), criadaEm: iso(u.created_at) }
}

async function lerEditorDe(banco: Leitor, usuarioId: string) {
  return banco
    .selectFrom('editores_revista as e')
    .innerJoin('revistas as r', 'r.id', 'e.revista_id')
    .select(['r.sigla', 'r.nome'])
    .where('e.usuario_id', '=', usuarioId)
    .orderBy('r.sigla')
    .execute()
}

// Autoria é o acesso de autor (quem criou e os coautores membros); o nome na lista de autores vem de autores_manuscrito.
export async function lerAutorias(banco: Leitor, usuarioId: string) {
  const linhas = await banco
    .selectFrom('acesso as ac')
    .innerJoin('manuscritos as m', 'm.id', 'ac.manuscrito_id')
    .innerJoin('revistas as r', 'r.id', 'm.revista_id')
    .leftJoin('autores_manuscrito as a', (j) => j.onRef('a.manuscrito_id', '=', 'm.id').on('a.usuario_id', '=', usuarioId))
    .leftJoin('publicacoes as p', 'p.manuscrito_id', 'm.id')
    .leftJoin('registros as rg', 'rg.id', 'p.registro_id')
    .select(['m.id', 'm.titulo', 'm.etapa', 'r.sigla', 'r.nome as revista', 'rg.sufixo', 'p.situacao as situacaoPublicacao', 'a.nome', 'a.afiliacao', 'a.orcid', 'm.created_at'])
    .where('ac.usuario_id', '=', usuarioId)
    .where('ac.papel', '=', 'autor')
    .where('ac.revogado_em', 'is', null)
    .where('m.deleted_at', 'is', null)
    .orderBy('m.created_at', 'desc')
    .execute()
  return linhas.map((l) => ({
    manuscritoId: l.id,
    titulo: l.titulo,
    revista: { sigla: l.sigla, nome: l.revista },
    etapa: l.etapa as MeusDados['autorias'][number]['etapa'],
    registro: l.sufixo ?? null,
    situacaoPublicacao: (l.situacaoPublicacao ?? null) as MeusDados['autorias'][number]['situacaoPublicacao'],
    comoAutor: l.nome === null ? null : { nome: l.nome, afiliacao: l.afiliacao, orcid: l.orcid },
  }))
}

function consultaConvites(banco: Leitor, usuarioId: string) {
  return banco
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as rd', 'rd.id', 'c.rodada_id')
    .innerJoin('manuscritos as m', 'm.id', 'rd.manuscrito_id')
    .innerJoin('revistas as r', 'r.id', 'm.revista_id')
    .where('c.revisor_id', '=', usuarioId)
    .orderBy('c.created_at', 'desc')
}

async function lerRevisoes(banco: Leitor, usuarioId: string) {
  const linhas = await consultaConvites(banco, usuarioId)
    .leftJoin('pareceres as pa', (j) => j.onRef('pa.convite_id', '=', 'c.id').on('pa.situacao', '=', 'entregue'))
    .select(['m.titulo', 'r.sigla', 'r.nome as revista', 'rd.numero', 'c.situacao', 'pa.entregue_em', 'pa.recomendacao'])
    .execute()
  return linhas.map((l) => ({
    titulo: l.titulo,
    revista: { sigla: l.sigla, nome: l.revista },
    rodada: l.numero,
    situacao: l.situacao as MeusDados['revisoes'][number]['situacao'],
    parecerEntregueEm: isoOuNulo(l.entregue_em),
    recomendacao: l.recomendacao,
  }))
}

async function lerDeclaracoes(banco: Leitor, usuarioId: string) {
  const linhas = await consultaConvites(banco, usuarioId)
    .select(['m.titulo', 'r.sigla', 'r.nome as revista', 'c.tem_conflito', 'c.descricao_conflito', 'c.respondido_em', 'c.updated_at'])
    .where('c.tem_conflito', 'is not', null)
    .execute()
  return linhas.map((l) => ({
    titulo: l.titulo,
    revista: { sigla: l.sigla, nome: l.revista },
    temConflito: l.tem_conflito === true,
    descricao: l.descricao_conflito,
    declaradaEm: iso(l.respondido_em ?? l.updated_at),
  }))
}

export async function lerMeusDados(banco: Leitor, usuarioId: string): Promise<MeusDados> {
  const [perfil, editorDe, autorias, revisoes, declaracoes] = await Promise.all([
    lerPerfil(banco, usuarioId),
    lerEditorDe(banco, usuarioId),
    lerAutorias(banco, usuarioId),
    lerRevisoes(banco, usuarioId),
    lerDeclaracoes(banco, usuarioId),
  ])
  return { perfil, editorDe, autorias, revisoes, declaracoes }
}
