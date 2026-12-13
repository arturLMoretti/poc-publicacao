// Dados fictícios da segunda rodada, usados pelos testes das telas de comparar, reenviar, cartas e conferir.
export const ID = '00000000-0000-4000-8000-0000000000c1'
export const dia = '2026-12-02T15:00:00.000Z'

export const versaoDeTeste = (numero: number, secoes: { chave: string; titulo: string; texto: string }[], titulo = 'Adsorção fictícia em zeólita') => ({
  numero, titulo, resumo: 'Resumo fictício.', palavrasChave: ['a', 'b', 'c'], licenca: 'CC-BY-4.0', declaracaoConflito: 'Nenhum.', resumoSimples: null,
  secoes, autores: [], resumoMudancas: numero > 1 ? 'Mudei a Introdução.' : null, hashSha256: 'a'.repeat(64), criadaEm: dia,
})

export const manuscritoDeTeste = (extra: object = {}) => ({
  id: ID, titulo: 'Adsorção fictícia em zeólita', revista: { sigla: 'RQ', nome: 'Revista de Química Fictícia' }, etapa: 'em_revisao', etapaDesde: dia,
  prazoEm: null, versaoAtual: 2, atualizadoEm: dia, meuPapel: 'autor', rascunho: null, cienciaDadosPublicosEm: dia,
  versoes: [{ numero: 1, criadaEm: dia }, { numero: 2, criadaEm: dia }], eventos: [], ...extra,
})

