// Peças da revisão usadas por triagem, convites, parecer e decisão: eventos da linha do tempo, avisos,
// a rodada aberta e a passagem para "Aguardando decisão" quando todos os pareceres chegam.
import type { Banco, Transacao } from '../banco.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import type { LinhaManuscrito } from '../manuscritos/acesso.ts'
import { mudarEtapa } from './etapas.ts'

type Papel = 'autor' | 'editor' | 'revisor'

export interface NovoEvento {
  tipo: string
  // 'sistema' é o prazo que vence sozinho (rotina diária), sem pessoa por trás.
  papel: Papel | 'sistema'
  ator: string | null
  visivelPara: Papel[]
  numeroRevisor?: number | null
  versao?: number | null
  rodada?: number | null
  motivo?: string | null
  publicacaoId?: string | null
}

export async function registrarEvento(trx: Transacao, manuscritoId: string, e: NovoEvento) {
  await trx
    .insertInto('eventos')
    .values({
      manuscrito_id: manuscritoId,
      tipo: e.tipo,
      papel_ator: e.papel,
      ator_id: e.ator,
      visivel_para: e.visivelPara,
      numero_revisor: e.numeroRevisor ?? null,
      versao_numero: e.versao ?? null,
      rodada_numero: e.rodada ?? null,
      motivo: e.motivo ?? null,
      publicacao_id: e.publicacaoId ?? null,
    })
    .execute()
}

export const resumir = (titulo: string) => (titulo.length > 120 ? `${titulo.slice(0, 117)}...` : titulo)

export async function autoresDe(trx: Transacao, manuscritoId: string) {
  const linhas = await trx
    .selectFrom('acesso')
    .select('usuario_id')
    .where('manuscrito_id', '=', manuscritoId)
    .where('papel', '=', 'autor')
    .where('revogado_em', 'is', null)
    .execute()
  return linhas.map((l) => l.usuario_id)
}

// Editores da revista que não são autores deste manuscrito.
async function editoresDe(trx: Transacao, m: LinhaManuscrito) {
  const autores = await autoresDe(trx, m.id)
  const linhas = await trx.selectFrom('editores_revista').select('usuario_id').where('revista_id', '=', m.revista_id).execute()
  return linhas.map((l) => l.usuario_id).filter((u) => !autores.includes(u))
}

export async function avisarEditores(trx: Transacao, m: LinhaManuscrito, tipo: string, texto: string) {
  for (const editor of await editoresDe(trx, m)) await avisarComLink(trx, editor, { tipo, texto, link: `/m/${m.id}`, manuscrito_id: m.id })
}

export async function avisarAutores(trx: Transacao, m: LinhaManuscrito, tipo: string, texto: string) {
  for (const autor of await autoresDe(trx, m.id)) await avisarComLink(trx, autor, { tipo, texto, link: `/m/${m.id}`, manuscrito_id: m.id })
}

// A rodada sem decisão do manuscrito, com o número da versão que está em revisão.
export async function rodadaAberta(trx: Banco | Transacao, manuscritoId: string) {
  return trx
    .selectFrom('rodadas as r')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .select(['r.id', 'r.numero', 'r.versao_id', 'v.numero as versao'])
    .where('r.manuscrito_id', '=', manuscritoId)
    .where('r.decisao', 'is', null)
    .executeTakeFirst()
}

// Convites ainda em andamento: pendentes, ou aceitos sem parecer entregue.
export function convitesEmAberto(trx: Transacao, rodadaId: string) {
  return trx
    .selectFrom('convites_revisao as c')
    .leftJoin('pareceres as p', 'p.convite_id', 'c.id')
    .select(['c.id', 'c.revisor_id', 'c.situacao'])
    .where('c.rodada_id', '=', rodadaId)
    .where((eb) => eb.or([eb('c.situacao', '=', 'pendente'), eb.and([eb('c.situacao', '=', 'aceito'), eb.or([eb('p.situacao', 'is', null), eb('p.situacao', '!=', 'entregue')])])]))
    .execute()
}

async function contarEntregues(trx: Transacao, rodadaId: string) {
  const { n } = await trx
    .selectFrom('pareceres as p')
    .innerJoin('convites_revisao as c', 'c.id', 'p.convite_id')
    .select((eb) => eb.fn.countAll<string>().as('n'))
    .where('c.rodada_id', '=', rodadaId)
    .where('p.situacao', '=', 'entregue')
    .executeTakeFirstOrThrow()
  return Number(n)
}

// Em revisão, sem convite em aberto e com ao menos um parecer entregue: passa a "Aguardando decisão" e avisa.
export async function conferirTodosEntregues(trx: Transacao, m: LinhaManuscrito, rodadaId: string) {
  if (m.etapa !== 'em_revisao') return
  if ((await convitesEmAberto(trx, rodadaId)).length > 0) return
  if ((await contarEntregues(trx, rodadaId)) === 0) return
  await mudarEtapa(trx, m, 'decisao_editor', null)
  await avisarEditores(trx, m, 'pareceres_entregues', `Todos os pareceres de '${resumir(m.titulo)}' foram entregues. Falta a decisão.`)
}

export { contarEntregues }
