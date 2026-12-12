// Manuscrito fictício completo, usado pelos testes de submissão e de revisão.
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import type { pedidoDe } from './ajudantes.ts'

export const manuscritoCompleto = () => ({
  titulo: 'Adsorção fictícia de H2S em zeólita NaY',
  resumo: 'Resumo fictício do trabalho.',
  palavrasChave: ['adsorção', 'zeólita', 'PSA'],
  licenca: 'CC-BY-4.0',
  declaracaoConflito: 'Os autores declaram não haver conflito de interesses.',
  resumoSimples: 'Explicação fictícia em linguagem simples.',
  secoes: MODELO_SECOES.map((s) => ({ chave: s.chave, texto: `Texto fictício de ${s.titulo}.` })),
  autores: [
    { nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '0000-0002-1825-0097', eu: true },
    { nome: 'Beto Coautor Fictício', afiliacao: 'Instituto Fictício', orcid: '', eu: false },
  ],
})

// Cria, completa e envia um manuscrito; devolve o id.
export async function manuscritoEnviado(pedir: ReturnType<typeof pedidoDe>, cookie: string, sigla: string) {
  const novo = await pedir(cookie, 'POST', '/api/manuscritos', { sigla, titulo: 'Título provisório fictício' })
  const { id } = novo.json() as { id: string }
  const salvo = await pedir(cookie, 'PUT', `/api/manuscritos/${id}/rascunho`, manuscritoCompleto())
  const enviado = await pedir(cookie, 'POST', `/api/manuscritos/${id}/submeter`, { cienciaDadosPublicos: true })
  if (novo.statusCode !== 201 || salvo.statusCode !== 200 || enviado.statusCode !== 200) throw new Error('manuscrito não enviado')
  return id
}
