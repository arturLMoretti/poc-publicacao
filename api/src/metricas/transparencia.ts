// Pergunta de transparência (PRD seção 2; fluxos, Analytics): quando o manuscrito chega a Publicado ou Recusado,
// um autor responde "Você soube em que pé estava o artigo?", uma vez por manuscrito. A resposta vira só contagem:
// nada liga o sim ou o não à pessoa, e a resposta não aparece para o editor.
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoAutor, type LinhaManuscrito } from '../manuscritos/acesso.ts'
import { contar } from './contar.ts'

const ETAPAS_FINAIS = ['publicado', 'recusado']

export const podeResponderTransparencia = (m: Pick<LinhaManuscrito, 'etapa' | 'transparencia_respondida_em'>) =>
  ETAPAS_FINAIS.includes(m.etapa) && m.transparencia_respondida_em === null

export async function responderTransparencia(trx: Transacao, usuario: Usuario, id: string, resposta: 'sim' | 'nao') {
  const m = await abrirComoAutor(trx, usuario, id)
  if (!ETAPAS_FINAIS.includes(m.etapa)) throw new ErroApi('conflito', [{ campo: 'etapa', mensagem: 'A pergunta aparece quando o manuscrito é publicado ou recusado.' }])
  if (m.transparencia_respondida_em !== null) throw new ErroApi('conflito', [{ campo: 'resposta', mensagem: 'Esta pergunta já foi respondida para este manuscrito.' }])
  await trx.updateTable('manuscritos').set({ transparencia_respondida_em: new Date() }).where('id', '=', m.id).execute()
  await contar(trx, { tipo: 'transparencia_respondida', revistaId: m.revista_id, detalhe: resposta })
}
