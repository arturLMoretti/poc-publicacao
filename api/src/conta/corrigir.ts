// Corrigir meus dados (RF-030; FL-017). O perfil se corrige a qualquer momento, e a autoria nos manuscritos ainda não
// publicados acompanha: a próxima versão já sai corrigida. Depois de publicada, a autoria muda só por pedido ao
// editor, que publica uma correção (RF-023); o pedido fica na linha do tempo do manuscrito.
import type { z } from 'zod'
import type { pedidoCorrecaoAutoria, pedidoPerfil } from '@poc/compartilhado/meus-dados.ts'
import { mensagemCorrecaoPedida } from '@poc/compartilhado/meus-dados.ts'
import { avisarComLink } from '../autenticacao/contas.ts'
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Transacao } from '../banco.ts'
import { abrirPublicacaoComo, conflito, RETIRADA_NAO_MUDA } from '../publicacao/acesso.ts'
import { autoresDe, registrarEvento, resumir } from '../revisao/comum.ts'

// Etapas em que a autoria já não muda pelo perfil: a publicação tem a dela, e o recusado não gera versão nova.
const AUTORIA_FIXA = ['publicado', 'recusado'] as const

export async function corrigirPerfil(trx: Transacao, usuario: Usuario, p: z.output<typeof pedidoPerfil>) {
  await trx.updateTable('usuarios').set({ nome: p.nome, afiliacao: p.afiliacao, orcid: p.orcid, updated_at: new Date() }).where('id', '=', usuario.id).execute()
  await trx
    .updateTable('autores_manuscrito')
    .set({ nome: p.nome, afiliacao: p.afiliacao, orcid: p.orcid, updated_at: new Date() })
    .where('usuario_id', '=', usuario.id)
    .where('manuscrito_id', 'in', (eb) => eb.selectFrom('manuscritos').select('id').where('etapa', 'not in', AUTORIA_FIXA))
    .execute()
}

async function editoresDaRevista(trx: Transacao, revistaId: string, manuscritoId: string) {
  const autores = await autoresDe(trx, manuscritoId)
  const linhas = await trx.selectFrom('editores_revista').select('usuario_id').where('revista_id', '=', revistaId).execute()
  return linhas.map((l) => l.usuario_id).filter((u) => !autores.includes(u))
}

export async function pedirCorrecaoAutoria(trx: Transacao, usuario: Usuario, pedido: z.output<typeof pedidoCorrecaoAutoria>) {
  const { p } = await abrirPublicacaoComo(trx, usuario, pedido.registro, 'autor')
  if (p.situacao === 'retirada') throw conflito('registro', RETIRADA_NAO_MUDA)
  await trx.insertInto('pedidos_correcao_autoria').values({ publicacao_id: p.id, pedido_por: usuario.id, descricao: pedido.descricao }).execute()
  await registrarEvento(trx, p.manuscrito_id, { tipo: 'correcao_autoria_pedida', papel: 'autor', ator: usuario.id, visivelPara: ['autor', 'editor'], motivo: pedido.descricao, publicacaoId: p.id })
  const texto = `Um autor pediu correção da autoria de '${resumir(p.titulo)}'. Veja o pedido no histórico e publique a correção.`
  for (const editor of await editoresDaRevista(trx, p.revista_id, p.manuscrito_id)) {
    await avisarComLink(trx, editor, { tipo: 'correcao_autoria_pedida', texto, link: `/m/${p.manuscrito_id}`, manuscrito_id: p.manuscrito_id, publicacao_id: p.id })
  }
  return { mensagem: mensagemCorrecaoPedida(p.titulo) }
}

// Quando o editor publica a correção, os pedidos abertos da publicação ficam atendidos por ela.
export async function atenderPedidosDeCorrecao(trx: Transacao, editorId: string, publicacaoId: string, versaoPublicadaId: string) {
  await trx
    .updateTable('pedidos_correcao_autoria')
    .set({ situacao: 'atendido', resolvido_por: editorId, resolvido_em: new Date(), versao_publicada_id: versaoPublicadaId, updated_at: new Date() })
    .where('publicacao_id', '=', publicacaoId)
    .where('situacao', '=', 'aberto')
    .execute()
}
