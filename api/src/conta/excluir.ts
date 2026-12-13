// Excluir minha conta (RF-032; FL-018; AM-006). A senha de novo, e o banco faz o resto numa transação só, pela função
// excluir_conta: apaga rascunhos e manuscritos não publicados (com aviso aos editores dos que estavam em avaliação),
// deixa os pareceres entregues sem nome, desliga a coautoria e anonimiza o perfil. As publicações continuam no ar; a
// tela oferece a retirada (RF-033) antes. O arquivo de exportação, se houver, sai depois que a transação fecha.
import { sql } from 'kysely'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import { emTransacao, type Transacao } from '../banco.ts'
import { apagarArquivos } from './exportacao.ts'
import { exigirSenhaAtual } from './senha-atual.ts'

const EM_ANDAMENTO = ['submetido', 'triagem', 'em_revisao', 'decisao_editor', 'revisao_autor', 'aceito'] as const

// FL-018: quem editava revistas com manuscritos em andamento deixa a escolha de quem assume com o admin.
async function avisarAdminsSeEditor(trx: Transacao, usuarioId: string) {
  const revistas = await trx
    .selectFrom('editores_revista as e')
    .innerJoin('revistas as r', 'r.id', 'e.revista_id')
    .innerJoin('manuscritos as m', 'm.revista_id', 'e.revista_id')
    .select(['r.sigla', (eb) => eb.fn.countAll<string>().as('quantos')])
    .where('e.usuario_id', '=', usuarioId)
    .where('m.etapa', 'in', EM_ANDAMENTO)
    .where('m.deleted_at', 'is', null)
    .groupBy('r.sigla')
    .execute()
  if (revistas.length === 0) return
  const admins = await trx.selectFrom('usuarios').select('id').where('papel', '=', 'admin').where('id', '<>', usuarioId).execute()
  for (const r of revistas) {
    const n = Number(r.quantos)
    const texto = `Um editor de ${r.sigla} excluiu a conta e a revista tem ${n} ${n === 1 ? 'manuscrito' : 'manuscritos'} em andamento. Escolha quem assume.`
    if (admins.length > 0) await trx.insertInto('avisos').values(admins.map((a) => ({ usuario_id: a.id, tipo: 'editor_saiu', texto, link: `/r/${r.sigla}` }))).execute()
  }
}

export async function excluirConta(ctx: ContextoApi, usuario: Usuario, senha: string) {
  await exigirSenhaAtual(ctx, usuario.id, senha)
  const arquivos = await emTransacao(ctx.banco, usuario.id, async (trx) => {
    await avisarAdminsSeEditor(trx, usuario.id)
    const exportacoes = await trx.selectFrom('exportacoes_dados').select('caminho_arquivo').where('usuario_id', '=', usuario.id).execute()
    await sql`SELECT excluir_conta(${usuario.id}::uuid)`.execute(trx)
    return exportacoes.map((e) => e.caminho_arquivo)
  })
  await apagarArquivos(ctx.pastaExportacoes, arquivos)
}
