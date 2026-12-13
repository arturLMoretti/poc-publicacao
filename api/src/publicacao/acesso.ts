// Quem age numa publicação (matriz do TRD §4): corrigir, retratar e decidir a retirada são do editor da revista que
// não é autor; pedir a retirada e se manifestar são dos autores. O papel vem do manuscrito que virou a publicação.
// Trava primeiro o manuscrito e depois a publicação, na mesma ordem de publicar, para não haver espera cruzada.
import type { Usuario } from '../autenticacao/sessao.ts'
import type { Transacao } from '../banco.ts'
import { ErroApi } from '../erros.ts'
import { abrirComoAutor, abrirComoEditor } from '../manuscritos/acesso.ts'

function consultaPublicacao(trx: Transacao) {
  return trx
    .selectFrom('publicacoes as p')
    .innerJoin('registros as r', 'r.id', 'p.registro_id')
    .innerJoin('versoes_publicadas as vp', (j) => j.onRef('vp.publicacao_id', '=', 'p.id').onRef('vp.numero', '=', 'p.versao_publicada_atual'))
    .select(['p.id', 'p.manuscrito_id', 'p.situacao', 'p.versao_publicada_atual', 'r.sufixo', 'vp.titulo'])
}

async function manuscritoDa(trx: Transacao, sufixo: string) {
  const p = await trx.selectFrom('publicacoes as p').innerJoin('registros as r', 'r.id', 'p.registro_id').select('p.manuscrito_id').where('r.sufixo', '=', sufixo).executeTakeFirst()
  if (!p) throw new ErroApi('sem_acesso')
  return p.manuscrito_id
}

async function travar(trx: Transacao, sufixo: string) {
  return consultaPublicacao(trx).where('r.sufixo', '=', sufixo).forUpdate('p').executeTakeFirstOrThrow()
}

export type LinhaPublicacao = Awaited<ReturnType<typeof travar>>

export async function abrirPublicacaoComo(trx: Transacao, usuario: Usuario, sufixo: string, papel: 'autor' | 'editor') {
  const manuscritoId = await manuscritoDa(trx, sufixo)
  const m = papel === 'editor' ? await abrirComoEditor(trx, usuario, manuscritoId) : await abrirComoAutor(trx, usuario, manuscritoId)
  return { m, p: await travar(trx, sufixo) }
}

export const conflito = (campo: string, mensagem: string) => new ErroApi('conflito', [{ campo, mensagem }])
export const RETIRADA_NAO_MUDA = 'Esta publicação foi retirada e não muda mais.'
