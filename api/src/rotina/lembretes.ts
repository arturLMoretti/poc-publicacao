// Lembretes de prazo (RF-017; FL-002, FL-012): 2 dias antes de vencer, quem precisa agir recebe um aviso no sino.
// Os dias contam no calendário de Brasília (RNF-013). Se a rotina não rodou num dia, o lembrete sai na véspera.
// Cada prazo gera um lembrete só: a rotina pode rodar mais de uma vez no dia sem repetir.
import { type Expression, type RawBuilder, sql } from 'kysely'
import { textoDoLembrete, textoDoLembreteDeParecer } from '@poc/compartilhado/avisos.ts'
import type { Transacao } from '../banco.ts'
import { resumir } from '../revisao/comum.ts'

const FUSO = 'America/Sao_Paulo'
export const DIAS_ANTES = 2

export interface Alvo {
  usuario_id: string
  manuscrito_id: string
  publicacao_id: string | null
  titulo: string
  prazo: Date
  dias: number
}

interface Fonte {
  tipo: string
  buscar: (trx: Transacao, agora: Date) => Promise<Alvo[]>
  texto: (titulo: string, dias: number) => string
  link: (manuscritoId: string) => string
}

// Dias de calendário, em Brasília, entre agora e o prazo.
const diasAte = (prazo: Expression<Date | null>, agora: Date): RawBuilder<number> =>
  sql<number>`((${prazo} AT TIME ZONE ${FUSO})::date - (${agora}::timestamptz AT TIME ZONE ${FUSO})::date)`

// O prazo ainda não venceu e cai em até DIAS_ANTES dias.
const naJanela = (prazo: Expression<Date | null>, agora: Date) =>
  sql<boolean>`(${prazo} > ${agora}::timestamptz AND ${diasAte(prazo, agora)} BETWEEN 1 AND ${DIAS_ANTES})`

const ehAutor = (manuscrito: string, usuario: string) =>
  sql<boolean>`EXISTS (SELECT 1 FROM acesso a WHERE a.manuscrito_id = ${sql.ref(manuscrito)} AND a.usuario_id = ${sql.ref(usuario)}
    AND a.papel = 'autor' AND a.revogado_em IS NULL)`

// Triagem: os editores da revista que não são autores do manuscrito.
const triagem: Fonte = {
  tipo: 'lembrete_triagem',
  texto: (titulo, dias) => textoDoLembrete('triagem', titulo, dias),
  link: (id) => `/m/${id}`,
  buscar: (trx, agora) =>
    trx
      .selectFrom('manuscritos as m')
      .innerJoin('editores_revista as e', 'e.revista_id', 'm.revista_id')
      .select((eb) => ['e.usuario_id', 'm.id as manuscrito_id', sql<null>`NULL::uuid`.as('publicacao_id'), 'm.titulo', 'm.prazo_em as prazo', diasAte(eb.ref('m.prazo_em'), agora).as('dias')])
      .where('m.etapa', 'in', ['submetido', 'triagem'])
      .where('m.deleted_at', 'is', null)
      .where((eb) => naJanela(eb.ref('m.prazo_em'), agora))
      .where(sql<boolean>`NOT ${ehAutor('m.id', 'e.usuario_id')}`)
      .execute() as Promise<Alvo[]>,
}

// Convites da rodada aberta, com o título da versão que o revisor vê no convite.
const convites = (trx: Transacao) =>
  trx
    .selectFrom('convites_revisao as c')
    .innerJoin('rodadas as r', 'r.id', 'c.rodada_id')
    .innerJoin('versoes as v', 'v.id', 'r.versao_id')
    .innerJoin('manuscritos as m', 'm.id', 'r.manuscrito_id')
    .where('r.decisao', 'is', null)
    .where('m.deleted_at', 'is', null)

const aceite: Fonte = {
  tipo: 'lembrete_aceite',
  texto: (titulo, dias) => textoDoLembrete('responder ao convite de revisão', titulo, dias),
  link: () => '/revisoes',
  buscar: (trx, agora) =>
    convites(trx)
      .select((eb) => ['c.revisor_id as usuario_id', 'm.id as manuscrito_id', sql<null>`NULL::uuid`.as('publicacao_id'), 'v.titulo', 'c.prazo_aceite_em as prazo', diasAte(eb.ref('c.prazo_aceite_em'), agora).as('dias')])
      .where('c.situacao', '=', 'pendente')
      .where((eb) => naJanela(eb.ref('c.prazo_aceite_em'), agora))
      .execute() as Promise<Alvo[]>,
}

const parecer: Fonte = {
  tipo: 'lembrete_parecer',
  texto: textoDoLembreteDeParecer,
  link: (id) => `/m/${id}/parecer`,
  buscar: (trx, agora) =>
    convites(trx)
      .leftJoin('pareceres as p', 'p.convite_id', 'c.id')
      .select((eb) => ['c.revisor_id as usuario_id', 'm.id as manuscrito_id', sql<null>`NULL::uuid`.as('publicacao_id'), 'v.titulo', 'c.prazo_parecer_em as prazo', diasAte(eb.ref('c.prazo_parecer_em'), agora).as('dias')])
      .where('c.situacao', '=', 'aceito')
      .where((eb) => eb.or([eb('p.situacao', 'is', null), eb('p.situacao', '<>', 'entregue')]))
      .where((eb) => naJanela(eb.ref('c.prazo_parecer_em'), agora))
      .execute() as Promise<Alvo[]>,
}

// Reenvio: os autores, na última rodada decidida com pedido de revisão.
const resposta: Fonte = {
  tipo: 'lembrete_resposta',
  texto: (titulo, dias) => textoDoLembrete('reenviar a nova versão', titulo, dias),
  link: (id) => `/m/${id}/reenviar`,
  buscar: (trx, agora) =>
    trx
      .selectFrom('rodadas as r')
      .innerJoin('manuscritos as m', 'm.id', 'r.manuscrito_id')
      .innerJoin('acesso as a', (j) => j.onRef('a.manuscrito_id', '=', 'm.id').on('a.papel', '=', 'autor').on('a.revogado_em', 'is', null))
      .select((eb) => ['a.usuario_id', 'm.id as manuscrito_id', sql<null>`NULL::uuid`.as('publicacao_id'), 'm.titulo', 'r.prazo_resposta_em as prazo', diasAte(eb.ref('r.prazo_resposta_em'), agora).as('dias')])
      .where('m.etapa', '=', 'revisao_autor')
      .where('m.deleted_at', 'is', null)
      .where(sql<boolean>`r.numero = (SELECT max(r2.numero) FROM rodadas r2 WHERE r2.manuscrito_id = m.id)`)
      .where((eb) => naJanela(eb.ref('r.prazo_resposta_em'), agora))
      .execute() as Promise<Alvo[]>,
}

// Pedidos de retirada em andamento, com o título da versão publicada atual.
const retiradas = (trx: Transacao) =>
  trx
    .selectFrom('retiradas as rt')
    .innerJoin('publicacoes as p', 'p.id', 'rt.publicacao_id')
    .innerJoin('versoes_publicadas as vp', (j) => j.onRef('vp.publicacao_id', '=', 'p.id').onRef('vp.numero', '=', 'p.versao_publicada_atual'))

// Coautores membros que ainda não se manifestaram.
const manifestacao: Fonte = {
  tipo: 'lembrete_manifestacao',
  texto: (titulo, dias) => textoDoLembrete('se manifestar sobre o pedido de retirada', titulo, dias),
  link: (id) => `/m/${id}/retirada`,
  buscar: (trx, agora) =>
    retiradas(trx)
      .innerJoin('acesso as a', (j) => j.onRef('a.manuscrito_id', '=', 'p.manuscrito_id').on('a.papel', '=', 'autor').on('a.revogado_em', 'is', null))
      .select((eb) => ['a.usuario_id', 'p.manuscrito_id', 'p.id as publicacao_id', 'vp.titulo', 'rt.prazo_manifestacao_em as prazo', diasAte(eb.ref('rt.prazo_manifestacao_em'), agora).as('dias')])
      .where('rt.situacao', '=', 'aberto')
      .whereRef('a.usuario_id', '<>', 'rt.pedido_por')
      .where(sql<boolean>`NOT EXISTS (SELECT 1 FROM manifestacoes_retirada mr WHERE mr.retirada_id = rt.id AND mr.coautor_id = a.usuario_id)`)
      .where((eb) => naJanela(eb.ref('rt.prazo_manifestacao_em'), agora))
      .execute() as Promise<Alvo[]>,
}

const decisaoRetirada: Fonte = {
  tipo: 'lembrete_decisao_retirada',
  texto: (titulo, dias) => textoDoLembrete('decidir o pedido de retirada', titulo, dias),
  link: (id) => `/m/${id}/retirada`,
  buscar: (trx, agora) =>
    retiradas(trx)
      .innerJoin('editores_revista as e', 'e.revista_id', 'p.revista_id')
      .select((eb) => ['e.usuario_id', 'p.manuscrito_id', 'p.id as publicacao_id', 'vp.titulo', 'rt.prazo_decisao_em as prazo', diasAte(eb.ref('rt.prazo_decisao_em'), agora).as('dias')])
      .where('rt.situacao', 'in', ['aberto', 'pronto_para_decisao'])
      .where(sql<boolean>`NOT ${ehAutor('p.manuscrito_id', 'e.usuario_id')}`)
      .where((eb) => naJanela(eb.ref('rt.prazo_decisao_em'), agora))
      .execute() as Promise<Alvo[]>,
}

export const FONTES: readonly Fonte[] = [triagem, aceite, parecer, resposta, manifestacao, decisaoRetirada]

// Já lembrou deste prazo? Um prazo novo (prorrogado ou de outra rodada) fica mais de 3 dias depois do lembrete antigo.
async function jaLembrado(trx: Transacao, tipo: string, a: Alvo) {
  const achado = await trx
    .selectFrom('avisos')
    .select('id')
    .where('usuario_id', '=', a.usuario_id)
    .where('tipo', '=', tipo)
    .where('manuscrito_id', '=', a.manuscrito_id)
    .where('created_at', '>=', sql<Date>`${a.prazo}::timestamptz - interval '3 days'`)
    .executeTakeFirst()
  return achado !== undefined
}

export async function enviarLembretes(trx: Transacao, agora = new Date()) {
  let enviados = 0
  for (const fonte of FONTES) {
    for (const a of await fonte.buscar(trx, agora)) {
      if (await jaLembrado(trx, fonte.tipo, a)) continue
      await trx
        .insertInto('avisos')
        .values({
          usuario_id: a.usuario_id,
          tipo: fonte.tipo,
          texto: fonte.texto(resumir(a.titulo), Number(a.dias)),
          link: fonte.link(a.manuscrito_id),
          manuscrito_id: a.manuscrito_id,
          publicacao_id: a.publicacao_id,
          created_at: agora,
        })
        .execute()
      enviados += 1
    }
  }
  return enviados
}
