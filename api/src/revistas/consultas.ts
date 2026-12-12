// Leitura de revistas para as rotas (RF-034): dados, editores e contagens, na forma que o app recebe.
import type { Selectable } from 'kysely'
import type { Revistas } from '@poc/compartilhado/banco.ts'
import type { Revista } from '@poc/compartilhado/revistas.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'

// Etapas em que o manuscrito ainda depende de um editor.
export const EM_ANDAMENTO = ['submetido', 'triagem', 'em_revisao', 'decisao_editor', 'revisao_autor', 'aceito'] as const

type Leitor = Banco | Transacao
type LinhaRevista = Selectable<Revistas> & { publicacoes: string | number | bigint | null; em_andamento: string | number | bigint | null }

function consultaRevistas(banco: Leitor) {
  return banco
    .selectFrom('revistas as r')
    .selectAll('r')
    .select((eb) => [
      eb.selectFrom('publicacoes as p').select(eb.fn.countAll().as('n')).whereRef('p.revista_id', '=', 'r.id').as('publicacoes'),
      eb
        .selectFrom('manuscritos as m')
        .select(eb.fn.countAll().as('n'))
        .whereRef('m.revista_id', '=', 'r.id')
        .where('m.etapa', 'in', EM_ANDAMENTO)
        .where('m.deleted_at', 'is', null)
        .as('em_andamento'),
    ])
}

async function editoresDe(banco: Leitor, revistas: string[]) {
  if (revistas.length === 0) return []
  return banco
    .selectFrom('editores_revista as e')
    .innerJoin('usuarios as u', 'u.id', 'e.usuario_id')
    .select(['e.revista_id', 'u.id', 'u.nome'])
    .where('e.revista_id', 'in', revistas)
    .orderBy('u.nome')
    .execute()
}

function paraResposta(linha: LinhaRevista, editores: { id: string; nome: string | null }[], usuario: Usuario): Revista {
  return {
    id: linha.id,
    sigla: linha.sigla,
    nome: linha.nome,
    descricao: linha.descricao,
    area: linha.area,
    licencaPadrao: linha.licenca_padrao,
    prazos: {
      triagem: linha.prazo_triagem_dias,
      aceite: linha.prazo_aceite_dias,
      parecer: linha.prazo_parecer_dias,
      respostaAutor: linha.prazo_resposta_autor_dias,
    },
    situacao: linha.situacao === 'encerrada' ? 'encerrada' : 'ativa',
    encerradaEm: linha.encerrada_em?.toISOString() ?? null,
    editores: editores.map((e) => ({ id: e.id, nome: e.nome ?? '' })),
    publicacoes: Number(linha.publicacoes ?? 0),
    manuscritosEmAndamento: Number(linha.em_andamento ?? 0),
    souEditor: editores.some((e) => e.id === usuario.id),
  }
}

// Quem não é admin vê as revistas ativas e as encerradas de que é editor.
export async function listarRevistas(banco: Leitor, usuario: Usuario, sigla?: string): Promise<Revista[]> {
  let consulta = consultaRevistas(banco).orderBy('r.nome')
  if (sigla) consulta = consulta.where('r.sigla', '=', sigla)
  const linhas = await consulta.execute()
  const editores = await editoresDe(banco, linhas.map((l) => l.id))
  return linhas
    .map((l) => paraResposta(l, editores.filter((e) => e.revista_id === l.id), usuario))
    .filter((r) => usuario.papel === 'admin' || r.situacao === 'ativa' || r.souEditor)
}

export async function revistaVisivel(banco: Leitor, usuario: Usuario, sigla: string): Promise<Revista> {
  const [revista] = await listarRevistas(banco, usuario, sigla)
  if (!revista) throw new ErroApi('sem_acesso')
  return revista
}

// A revista travada para a mudança, para duas mudanças ao mesmo tempo não se cruzarem.
export async function travarRevista(trx: Transacao, sigla: string) {
  const linha = await trx.selectFrom('revistas').select(['id', 'sigla', 'nome', 'situacao']).where('sigla', '=', sigla).forUpdate().executeTakeFirst()
  if (!linha) throw new ErroApi('sem_acesso')
  return linha
}

export type RevistaTravada = Awaited<ReturnType<typeof travarRevista>>
