// Páginas públicas pela rota, sem conta (RF-020, RF-021, RF-024, RF-028; FL-015, FL-016): página do registro com
// metatags, citação e texto; BibTeX e RIS; página da revista com paginação; sitemap; CSS e JS das páginas.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { adminLogado, bancoDeTeste, bancoDono, pedidoDe, pessoaLogada, revistaDeTeste, servidorDeTeste, siglaNova } from './ajudantes.ts'
import { manuscritoEnviado } from './manuscrito-de-teste.ts'

const banco = bancoDeTeste()
const dono = bancoDono()
let app: FastifyInstance
let pedir: ReturnType<typeof pedidoDe>
let editor: Awaited<ReturnType<typeof pessoaLogada>>
let autor: Awaited<ReturnType<typeof pessoaLogada>>
let revista: { id: string; sigla: string; nome: string }
let sufixo = ''

// Publicação direta: manuscrito enviado, marcado como aceito pelo dono e publicado pelo editor.
async function publicada(sigla = revista.sigla) {
  const id = await manuscritoEnviado(pedir, autor.cookie, sigla)
  await dono.updateTable('manuscritos').set({ etapa: 'aceito' }).where('id', '=', id).execute()
  const r = await pedir(editor.cookie, 'POST', `/api/manuscritos/${id}/publicar`)
  expect(r.statusCode).toBe(201)
  return (r.json() as { sufixo: string }).sufixo
}

const abrir = (url: string) => app.inject({ method: 'GET', url })

beforeAll(async () => {
  app = await servidorDeTeste(banco)
  await app.ready()
  pedir = pedidoDe(app)
  const admin = await adminLogado(app, banco)
  editor = await pessoaLogada(app, banco)
  autor = await pessoaLogada(app, banco, false)
  revista = await revistaDeTeste(app, admin.cookie, [editor.id])
  sufixo = await publicada()
})

afterAll(async () => {
  await app.close()
  await banco.destroy()
  await dono.destroy()
})

describe('página do registro (RF-020, RF-024; FL-015)', () => {
  it('abre sem conta, com o registro em destaque, autores, revista, licença, resumos, texto e versões', async () => {
    const r = await abrir(`/REQ/${sufixo}`)
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toBe('text/html; charset=utf-8')
    expect(r.headers['cache-control']).toBe('public, max-age=300')
    const pagina = r.body
    expect(pagina).toContain(`Registro <strong>REQ/${sufixo}</strong>`)
    expect(pagina).toContain('<h1>Adsorção fictícia de H2S em zeólita NaY</h1>')
    expect(pagina).toContain('Ana Autora Fictícia')
    expect(pagina).toContain('https://orcid.org/0000-0002-1825-0097')
    expect(pagina).toContain(`<a href="/revista/${revista.sigla}">Revista Fictícia de Testes</a>`)
    expect(pagina).toContain('https://creativecommons.org/licenses/by/4.0/')
    expect(pagina).toContain('Em linguagem simples')
    expect(pagina).toContain('Texto fictício de Introdução.')
    expect(pagina).toContain('Versão 1 (esta), publicada em')
    // Nenhum script ou estilo dentro do HTML: a CSP do Caddy só aceita arquivos do próprio site.
    expect(pagina).not.toMatch(/<script>|<style|style="|onclick=/)
    expect(pagina).toContain('<script src="/api/publico/pagina.js" defer></script>')
  })

  it('traz as metatags do Google Acadêmico e da prévia em rede social (RNF-012, RF-024)', async () => {
    const pagina = (await abrir(`/REQ/${sufixo}`)).body
    const endereco = `https://app.teste/REQ/${sufixo}`
    expect(pagina).toContain(`<link rel="canonical" href="${endereco}">`)
    expect(pagina).toContain('<meta name="citation_title" content="Adsorção fictícia de H2S em zeólita NaY">')
    expect(pagina).toContain('<meta name="citation_author" content="Beto Coautor Fictício">')
    expect(pagina).toContain('<meta name="citation_author_institution" content="Universidade Fictícia">')
    expect(pagina).toMatch(/<meta name="citation_publication_date" content="\d{4}\/\d{2}\/\d{2}">/)
    expect(pagina).toContain('<meta name="citation_journal_title" content="Revista Fictícia de Testes">')
    expect(pagina).toContain('<meta property="og:title" content="Adsorção fictícia de H2S em zeólita NaY">')
    expect(pagina).toContain('<meta property="og:description" content="Revista Fictícia de Testes · Explicação fictícia em linguagem simples.">')
    expect(pagina).toContain(`<meta property="og:url" content="${endereco}">`)
    expect(pagina).not.toContain('citation_doi')
  })

  it('mostra como citar em ABNT e APA, com botões de copiar e os arquivos de referência (RF-021)', async () => {
    const pagina = (await abrir(`/REQ/${sufixo}`)).body
    expect(pagina).toMatch(/<p id="cit-abnt">FICTÍCIA, Ana Autora; FICTÍCIO, Beto Coautor\. Adsorção fictícia de H2S em zeólita NaY\. Revista Fictícia de Testes, \d{4}\. Registro: REQ\/\d{4}\.\d{5}\./)
    expect(pagina).toContain('<p id="cit-apa">Fictícia, A. A., &amp; Fictício, B. C. (')
    expect(pagina).toContain('data-copiar="cit-abnt"')
    expect(pagina).toContain(`<a href="/REQ/${sufixo}.bib" download>BibTeX</a>`)
    expect(pagina).toContain(`<a href="/REQ/${sufixo}.ris" download>RIS</a>`)
  })

  it('não mostra nome de revisor nem e-mail de ninguém', async () => {
    const pagina = (await abrir(`/REQ/${sufixo}`)).body
    expect(pagina).not.toMatch(/@exemplo\.test|Revisor|Revisora|notaEditor|confidencial/i)
  })

  it('registro que não existe dá 404 com a dica do formato, e endereço estranho não vira texto da página', async () => {
    const r = await abrir('/REQ/2026.99999')
    expect(r.statusCode).toBe(404)
    expect(r.body).toContain('Não encontramos uma publicação com o registro REQ/2026.99999. Confira se o código está completo, como REQ/2026.00042.')
    expect(r.body).toContain('<meta name="robots" content="noindex">')
    const estranho = await abrir('/REQ/%3Cscript%3Ex')
    expect(estranho.statusCode).toBe(404)
    expect(estranho.body).toContain('REQ/&lt;script&gt;x')
    expect(estranho.body).not.toContain('<script>x')
  })
})

describe('arquivos de referência (RF-021)', () => {
  it('BibTeX baixa com o nome do registro e os campos da publicação', async () => {
    const r = await abrir(`/REQ/${sufixo}.bib`)
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toBe('application/x-bibtex; charset=utf-8')
    expect(r.headers['content-disposition']).toBe(`attachment; filename="REQ-${sufixo}.bib"`)
    expect(r.body).toContain(`@article{REQ${sufixo.replace('.', '')},`)
    expect(r.body).toContain('author = {Fictícia, Ana Autora and Fictício, Beto Coautor}')
    expect(r.body).toContain(`url = {https://app.teste/REQ/${sufixo}}`)
  })

  it('RIS baixa com as etiquetas e termina em ER', async () => {
    const r = await abrir(`/REQ/${sufixo}.ris`)
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toBe('application/x-research-info-systems; charset=utf-8')
    const linhas = r.body.split('\r\n')
    expect(linhas[0]).toBe('TY  - JOUR')
    expect(linhas).toContain(`AN  - REQ/${sufixo}`)
    expect(linhas).toContain('AU  - Fictícia, Ana Autora')
    expect(linhas.at(-2)).toBe('ER  - ')
  })

  it('formato que não existe dá 404', async () => {
    expect((await abrir(`/REQ/${sufixo}.pdf`)).statusCode).toBe(404)
  })
})

describe('página da revista (RF-028; FL-016)', () => {
  it('lista as publicações da revista sem conta, com título, autores e registro', async () => {
    const r = await abrir(`/revista/${revista.sigla.toLowerCase()}`)
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('<h1>Revista Fictícia de Testes</h1>')
    expect(r.body).toContain(`<a href="/REQ/${sufixo}">Adsorção fictícia de H2S em zeólita NaY</a>`)
    expect(r.body).toContain('Ana Autora Fictícia; Beto Coautor Fictício')
    expect(r.body).toContain(`<link rel="canonical" href="https://app.teste/revista/${revista.sigla}">`)
  })

  it('revista sem publicação mostra o aviso de vazio; revista encerrada mostra a faixa e segue aberta', async () => {
    const admin = await adminLogado(app, banco)
    const vazia = await revistaDeTeste(app, admin.cookie, [editor.id])
    expect((await abrir(`/revista/${vazia.sigla}`)).body).toContain('Ainda não há publicações nesta revista.')
    expect((await pedir(admin.cookie, 'POST', `/api/revistas/${vazia.sigla}/encerrar`)).statusCode).toBe(200)
    const encerrada = await abrir(`/revista/${vazia.sigla}?pagina=1`)
    expect(encerrada.statusCode).toBe(200)
    expect(encerrada.body).toMatch(/Revista encerrada em \d{1,2} de [a-zç]+ de \d{4}\. As publicações continuam disponíveis\./)
  })

  it('mostra 20 por página e "Carregar mais" leva às mais antigas; página além da última dá 404', async () => {
    const admin = await adminLogado(app, banco)
    const grande = await revistaDeTeste(app, admin.cookie, [editor.id])
    const sufixos: string[] = []
    for (let i = 0; i < 21; i++) sufixos.push(await publicada(grande.sigla))
    const primeira = (await abrir(`/revista/${grande.sigla}`)).body
    expect(primeira.match(/<li><a href="\/REQ\//g)).toHaveLength(20)
    expect(primeira).toContain(`<a href="/revista/${grande.sigla}?pagina=2">Carregar mais</a>`)
    const segunda = (await abrir(`/revista/${grande.sigla}?pagina=2`)).body
    expect(segunda).toContain(`/REQ/${sufixos.at(0) ?? ''}`)
    expect(segunda).not.toContain('Carregar mais')
    expect((await abrir(`/revista/${grande.sigla}?pagina=3`)).statusCode).toBe(404)
  })

  it('revista que não existe dá 404', async () => {
    expect((await abrir(`/revista/${siglaNova()}`)).statusCode).toBe(404)
    expect((await abrir('/revista/não-é-sigla')).statusCode).toBe(404)
  })
})

describe('sitemap, CSS e JS', () => {
  it('o sitemap tem a página do registro e a da revista', async () => {
    const r = await abrir('/sitemap.xml')
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toBe('application/xml; charset=utf-8')
    expect(r.body).toContain(`<loc>https://app.teste/REQ/${sufixo}</loc>`)
    expect(r.body).toContain(`<loc>https://app.teste/revista/${revista.sigla}</loc>`)
  })

  it('publicar limpa o cache: o registro novo entra na revista e no sitemap na hora', async () => {
    await abrir(`/revista/${revista.sigla}`)
    await abrir('/sitemap.xml')
    const novo = await publicada()
    expect((await abrir(`/revista/${revista.sigla}`)).body).toContain(`/REQ/${novo}`)
    expect((await abrir('/sitemap.xml')).body).toContain(`/REQ/${novo}`)
  })

  it('serve o CSS e o JS das páginas', async () => {
    const css = await abrir('/api/publico/pagina.css')
    expect(css.statusCode).toBe(200)
    expect(css.headers['content-type']).toBe('text/css; charset=utf-8')
    const js = await abrir('/api/publico/pagina.js')
    expect(js.statusCode).toBe(200)
    expect(js.headers['content-type']).toBe('text/javascript; charset=utf-8')
    expect(js.body).toContain('navigator.clipboard')
  })
})
