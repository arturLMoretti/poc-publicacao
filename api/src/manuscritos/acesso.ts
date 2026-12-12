// Quem pode abrir um manuscrito e com qual papel (matriz do TRD §4; RF-005, RF-006).
// - Autor: quem tem acesso de autor. Vê o rascunho e, depois do envio, as versões e a linha do tempo.
// - Revisor: quem tem acesso de revisor (nasce ao aceitar o convite, lote 3).
// - Editor: editor da revista, com segundo fator, depois do envio. Quem é autor vê sempre como autor,
//   mesmo sendo editor da revista: a triagem vai para outro editor (decisão 1 dos fluxos).
// O admin que não é editor da revista não lê manuscritos. Sem acesso e inexistente dão a mesma resposta.
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Banco, Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'

type Leitor = Banco | Transacao
export type PapelNoManuscrito = 'autor' | 'editor' | 'revisor'

function consultaManuscrito(banco: Leitor, id: string) {
  return banco
    .selectFrom('manuscritos as m')
    .innerJoin('revistas as r', 'r.id', 'm.revista_id')
    .selectAll('m')
    .select(['r.sigla as revista_sigla', 'r.nome as revista_nome', 'r.situacao as revista_situacao', 'r.prazo_triagem_dias'])
    .where('m.id', '=', id)
    .where('m.deleted_at', 'is', null)
}

async function lerManuscrito(banco: Leitor, id: string, travar: boolean) {
  const consulta = consultaManuscrito(banco, id)
  return (travar ? consulta.forUpdate('m') : consulta).executeTakeFirst()
}

export type LinhaManuscrito = NonNullable<Awaited<ReturnType<typeof lerManuscrito>>>

async function papelDe(banco: Leitor, usuario: Usuario, m: LinhaManuscrito) {
  const acessos = await banco
    .selectFrom('acesso')
    .select(['papel', 'numero_revisor'])
    .where('manuscrito_id', '=', m.id)
    .where('usuario_id', '=', usuario.id)
    .where('revogado_em', 'is', null)
    .execute()
  const autor = acessos.find((a) => a.papel === 'autor')
  if (autor) return { papel: 'autor' as const, numeroRevisor: null }
  const revisor = acessos.find((a) => a.papel === 'revisor')
  if (revisor) return { papel: 'revisor' as const, numeroRevisor: revisor.numero_revisor }
  if (m.etapa === 'rascunho') return null
  const editor = await banco
    .selectFrom('editores_revista')
    .select('usuario_id')
    .where('revista_id', '=', m.revista_id)
    .where('usuario_id', '=', usuario.id)
    .executeTakeFirst()
  return editor ? { papel: 'editor' as const, numeroRevisor: null } : null
}

export async function abrirManuscrito(banco: Leitor, usuario: Usuario, id: string, travar = false) {
  const manuscrito = await lerManuscrito(banco, id, travar)
  if (!manuscrito) throw new ErroApi('sem_acesso')
  const acesso = await papelDe(banco, usuario, manuscrito)
  if (!acesso) throw new ErroApi('sem_acesso')
  if (acesso.papel === 'editor' && !usuario.segundoFatorAtivo) throw new ErroApi('segundo_fator_obrigatorio')
  return { manuscrito, ...acesso }
}

// Só quem escreve muda o rascunho e envia.
export async function abrirComoAutor(trx: Transacao, usuario: Usuario, id: string) {
  const aberto = await abrirManuscrito(trx, usuario, id, true)
  if (aberto.papel !== 'autor') throw new ErroApi('sem_acesso')
  return aberto.manuscrito
}
