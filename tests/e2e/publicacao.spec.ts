// Fluxo de envio a publicação na homologação (FL-001, FL-006 a FL-009, FL-015, FL-016). A preparação (enviar,
// convidar, parecer e aceitar) vai pela API, como as telas fazem; a publicação e as páginas públicas vão pelo
// navegador. Usa só contas e dados fictícios da homologação, indicados nas variáveis do README.
import { type APIRequestContext, expect, type Page, request, test } from '@playwright/test'
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { codigoTotp } from './totp.ts'

function variavel(nome: string): string {
  // eslint-disable-next-line security/detect-object-injection -- nome é sempre um dos nomes fixos do README
  const valor = process.env[nome]
  if (!valor) throw new Error(`Defina ${nome} (veja tests/e2e/README.md).`)
  return valor
}

const conta = (papel: 'AUTOR' | 'EDITOR' | 'REVISOR') => ({
  email: variavel(`E2E_${papel}_EMAIL`),
  senha: variavel(`E2E_${papel}_SENHA`),
  totp: process.env[`E2E_${papel}_TOTP`] ?? null,
})

// Sessão na API com o Origin do app, como o navegador manda (AM-018).
async function sessao(baseURL: string, c: ReturnType<typeof conta>): Promise<APIRequestContext> {
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: new URL(baseURL).origin } })
  const entrou = await api.post('/api/sessao', { data: { email: c.email, senha: c.senha } })
  expect(entrou.ok()).toBe(true)
  if (((await entrou.json()) as { segundoFator?: boolean }).segundoFator) {
    if (!c.totp) throw new Error(`A conta ${c.email} tem segundo fator: defina o segredo TOTP dela.`)
    expect((await api.post('/api/sessao/segundo-fator', { data: { codigo: codigoTotp(c.totp) } })).status()).toBe(204)
  }
  return api
}

async function ok<T>(resposta: Promise<{ ok: () => boolean; status: () => number; json: () => Promise<unknown> }>): Promise<T> {
  const r = await resposta
  expect(r.ok(), `status ${r.status()}`).toBe(true)
  return (r.status() === 204 ? null : await r.json()) as T
}

const marca = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
const titulo = `Adsorção fictícia de H2S em zeólita NaY (E2E ${marca})`

async function entrarPelaTela(page: Page, c: ReturnType<typeof conta>) {
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(c.email)
  await page.getByLabel('Senha').fill(c.senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  if (c.totp) {
    await page.getByLabel('Código').fill(codigoTotp(c.totp))
    await page.getByRole('button', { name: 'Confirmar' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Publicações' })).toBeVisible()
}

test('do envio à página pública do registro', async ({ page, browser, baseURL }) => {
  if (!baseURL) throw new Error('Defina E2E_URL.')
  const sigla = variavel('E2E_REVISTA')
  const autor = await sessao(baseURL, conta('AUTOR'))
  const editor = await sessao(baseURL, conta('EDITOR'))
  const revisor = await sessao(baseURL, conta('REVISOR'))

  // Autor envia (FL-001).
  const { id } = await ok<{ id: string }>(autor.post('/api/manuscritos', { data: { sigla, titulo: 'Título provisório fictício' } }))
  await ok(autor.put(`/api/manuscritos/${id}/rascunho`, {
    data: {
      titulo, resumo: 'Resumo fictício do trabalho.', palavrasChave: ['adsorção', 'zeólita'], licenca: 'CC-BY-4.0',
      declaracaoConflito: 'Os autores declaram não haver conflito de interesses.', resumoSimples: 'Explicação fictícia em linguagem simples.',
      secoes: MODELO_SECOES.map((s) => ({ chave: s.chave, texto: `Texto fictício de ${s.titulo}.` })),
      autores: [{ nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: '', eu: true }],
    },
  }))
  await ok(autor.post(`/api/manuscritos/${id}/submeter`, { data: { cienciaDadosPublicos: true } }))

  // Editor recebe e convida; revisor aceita e entrega o parecer; editor aceita (FL-006 a FL-008).
  await ok(editor.post(`/api/manuscritos/${id}/triagem`, { data: { acao: 'receber' } }))
  const { id: revisorId } = await ok<{ id: string }>(revisor.get('/api/eu'))
  const { convites } = await ok<{ convites: { id: string; revisor: { id: string } }[] }>(editor.post(`/api/manuscritos/${id}/convites`, { data: { revisorId } }))
  const cid = convites.find((c) => c.revisor.id === revisorId)?.id ?? ''
  await ok(revisor.post(`/api/revisoes/${cid}/resposta`, { data: { aceitar: true, temConflito: false } }))
  await ok(revisor.put(`/api/manuscritos/${id}/parecer`, {
    data: { resumoTrabalho: 'Resumo fictício.', pontosMaiores: null, pontosMenores: null, pontosFortes: 'Trabalho fictício claro.', recomendacao: 'aceitar', notaEditor: null },
  }))
  await ok(revisor.post(`/api/manuscritos/${id}/parecer/entregar`))
  await ok(editor.post(`/api/manuscritos/${id}/decisao`, { data: { decisao: 'aceitar', mensagem: 'Aceito. Mensagem fictícia.' } }))

  // Editor publica pela tela (FL-009).
  await entrarPelaTela(page, conta('EDITOR'))
  await page.goto(`/m/${id}`)
  await page.getByRole('link', { name: 'Publicar' }).click()
  await expect(page.getByText('1 autor sem ORCID. Dá para publicar; o ORCID ajuda no depósito de DOI depois.')).toBeVisible()
  await page.getByRole('button', { name: 'Publicar' }).click()
  await page.getByRole('button', { name: 'Confirmar e publicar' }).click()
  const status = page.getByRole('status').filter({ hasText: 'Publicado. Registro: REQ/' })
  await expect(status).toBeVisible()
  const codigo = /REQ\/\d{4}\.\d{5}/.exec((await status.textContent()) ?? '')?.[0] ?? ''

  // Qualquer pessoa, sem conta, abre a página do registro e a da revista (FL-015, FL-016).
  const anonimo = await browser.newPage()
  await anonimo.goto(`/${codigo}`)
  await expect(anonimo.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
  await expect(anonimo.getByText(`Registro ${codigo}`)).toBeVisible()
  await expect(anonimo.locator('meta[name="citation_title"]')).toHaveAttribute('content', titulo)
  await expect(anonimo.getByRole('button', { name: 'Copiar ABNT' })).toBeVisible()
  await anonimo.goto(`/revista/${sigla}`)
  await expect(anonimo.getByRole('link', { name: titulo })).toHaveAttribute('href', `/${codigo}`)

  for (const api of [autor, editor, revisor]) await api.dispose()
})
