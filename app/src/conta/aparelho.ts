// O que o app guarda no navegador começa com "poc:" (AM-014). Sem sessão (a pessoa saiu, excluiu a conta ou a
// sessão venceu), tudo isso é apagado, para não ficar num computador compartilhado.
export const PREFIXO_APARELHO = 'poc:'

export function esquecerDadosDoAparelho() {
  const chaves = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i))
  for (const chave of chaves) if (chave?.startsWith(PREFIXO_APARELHO)) window.localStorage.removeItem(chave)
}
