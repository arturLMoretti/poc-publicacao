// Publicação fictícia pronta para os testes do lote 6: revista com editor, manuscrito do autor enviado, aceito direto
// no banco e publicado pela rota. O manuscrito de teste tem um coautor sem conta (Beto); coautores membros entram
// por acesso de autor.
import { expect } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import type { Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { type adminLogado, type bancoDeTeste, type bancoDono, type pedidoDe, pessoaLogada, revistaDeTeste } from './ajudantes.ts'
import { manuscritoEnviado } from './manuscrito-de-teste.ts'

export interface AmbientePublicacao {
  app: FastifyInstance
  banco: ReturnType<typeof bancoDeTeste>
  dono: ReturnType<typeof bancoDono>
  admin: Awaited<ReturnType<typeof adminLogado>>
  pedir: ReturnType<typeof pedidoDe>
}

export function ajudantesDePublicacao(ambiente: () => AmbientePublicacao) {
  const pedir: AmbientePublicacao['pedir'] = (...args) => ambiente().pedir(...args)
  const membro = (segundoFator = true) => pessoaLogada(ambiente().app, ambiente().banco, segundoFator)

  async function publicada() {
    const editor = await membro()
    const autor = await membro(false)
    const revista = await revistaDeTeste(ambiente().app, ambiente().admin.cookie, [editor.id])
    const id = await manuscritoEnviado(pedir, autor.cookie, revista.sigla)
    await ambiente().dono.updateTable('manuscritos').set({ etapa: 'aceito' }).where('id', '=', id).execute()
    const r = await pedir(editor.cookie, 'POST', `/api/manuscritos/${id}/publicar`)
    expect(r.statusCode).toBe(201)
    return { editor, autor, revista, id, sufixo: (r.json() as Publicacao).sufixo }
  }
  type Publicada = Awaited<ReturnType<typeof publicada>>

  // Outro membro como coautor com conta da publicação.
  async function coautor(c: Publicada) {
    const pessoa = await membro(false)
    await ambiente().dono.insertInto('acesso').values({ manuscrito_id: c.id, usuario_id: pessoa.id, papel: 'autor', concedido_por: c.autor.id }).execute()
    return pessoa
  }

  // O conteúdo atual da publicação no formato da correção, com a nota e as mudanças dadas.
  function correcaoDe(p: Publicacao, mudancas: Record<string, unknown> = {}) {
    return {
      titulo: p.titulo,
      resumo: p.resumo,
      resumoSimples: p.resumoSimples,
      palavrasChave: p.palavrasChave,
      secoes: MODELO_SECOES.map((m) => ({ chave: m.chave, texto: p.secoes?.find((s) => s.chave === m.chave)?.texto ?? '' })),
      autores: p.autores,
      nota: 'Corrigida a afiliação fictícia.',
      ...mudancas,
    }
  }

  const lerPublica = async (sufixo: string) => (await ambiente().app.inject({ method: 'GET', url: `/api/publicacoes/${sufixo}` })).json() as Publicacao
  const pagina = async (caminho: string) => (await ambiente().app.inject({ method: 'GET', url: caminho })).body
  const eventosDe = async (id: string) =>
    (await ambiente().dono.selectFrom('eventos').select(['tipo', 'papel_ator', 'motivo']).where('manuscrito_id', '=', id).orderBy('id').execute())
  const avisosDe = (usuarioId: string) => ambiente().dono.selectFrom('avisos').select(['tipo', 'texto', 'link']).where('usuario_id', '=', usuarioId).orderBy('created_at').execute()
  const mensagens = (r: { json: () => unknown }) => ((r.json() as { campos?: { mensagem: string }[] }).campos ?? []).map((c) => c.mensagem)

  return { membro, publicada, coautor, correcaoDe, lerPublica, pagina, eventosDe, avisosDe, mensagens }
}
