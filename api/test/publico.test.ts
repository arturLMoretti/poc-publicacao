// Peças das páginas públicas sem banco: escape, licença, corte do resumo, página do registro com DOI, sem texto e
// com correção, página da revista, sitemap e o cache de 5 minutos.
import { describe, expect, it } from 'vitest'
import type { Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { CachePaginas, VALIDADE_MS } from '../src/publico/cache.ts'
import { cortar, escapar, h, html, licencaLegivel, paragrafos } from '../src/publico/html.ts'
import { paginaDoRegistro } from '../src/publico/registro.ts'
import { paginaDaRevista, sitemap } from '../src/publico/revista.ts'

const base: Publicacao = {
  registro: 'REQ/2026.00042',
  sufixo: '2026.00042',
  titulo: 'Título fictício',
  autores: [{ nome: 'Ana Autora Fictícia', afiliacao: 'Universidade Fictícia', orcid: null, correspondente: true }],
  revista: { sigla: 'RFT', nome: 'Revista Fictícia' },
  resumoSimples: null,
  publicadaEm: '2026-12-13T12:00:00.000Z',
  situacao: 'normal',
  versao: 1,
  versaoAtual: 1,
  retratacao: null,
  retirada: null,
  resumo: 'Resumo fictício.',
  palavrasChave: [],
  licenca: 'CC-BY-4.0',
  doi: null,
  secoes: [{ chave: 'introducao', titulo: 'Introdução', texto: 'Texto fictício.' }],
  versoes: [{ numero: 1, publicadaEm: '2026-12-13T12:00:00.000Z', nota: null }],
  endereco: 'https://app.teste/REQ/2026.00042',
}
const ACESSO = new Date('2026-12-14T15:00:00.000Z')

describe('html', () => {
  it('escapa todo valor, menos o que já é Html, e junta listas', () => {
    expect(escapar(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
    expect(h`<p>${'<b>'}${html('<i>ok</i>')}${['a', 'b']}${null}${false}${7}</p>`.html).toBe('<p>&lt;b&gt;<i>ok</i>ab7</p>')
  })

  it('separa parágrafos pelas quebras de linha e ignora linhas vazias', () => {
    expect(paragrafos('um\n\n  dois  \n').map((p) => p.html)).toEqual(['<p>um</p>', '<p>dois</p>'])
  })

  it('mostra a licença Creative Commons com o endereço oficial', () => {
    expect(licencaLegivel('CC-BY-NC-SA-4.0')).toEqual({ rotulo: 'CC BY-NC-SA 4.0', endereco: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' })
    expect(licencaLegivel('CC0-1.0')).toEqual({ rotulo: 'CC0 1.0', endereco: 'https://creativecommons.org/publicdomain/zero/1.0/' })
    expect(licencaLegivel('Todos os direitos reservados')).toEqual({ rotulo: 'Todos os direitos reservados', endereco: null })
  })

  it('corta o resumo na última palavra antes do limite', () => {
    expect(cortar('curto  e\n simples', 300)).toBe('curto e simples')
    expect(cortar('uma frase longa demais', 12)).toBe('uma frase…')
    expect(cortar('semespacoalgum', 5)).toBe('seme…')
  })
})

describe('página do registro', () => {
  it('escapa o que veio do autor', () => {
    const pagina = paginaDoRegistro({ ...base, titulo: '<script>alert(1)</script>' }, ACESSO)
    expect(pagina).not.toContain('<script>alert')
    expect(pagina).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('com DOI, mostra o DOI sem tirar o registro do lugar e põe o DOI na citação e nas metatags', () => {
    const pagina = paginaDoRegistro({ ...base, doi: '10.99999/req.2026.00042' }, ACESSO)
    expect(pagina).toContain('Registro <strong>REQ/2026.00042</strong>')
    expect(pagina).toContain('DOI: <a href="https://doi.org/10.99999/req.2026.00042">10.99999/req.2026.00042</a> · Registro original: REQ/2026.00042')
    expect(pagina).toContain('<meta name="citation_doi" content="10.99999/req.2026.00042">')
    expect(pagina).toContain('DOI: 10.99999/req.2026.00042. Disponível em')
  })

  it('a descrição usa o resumo quando não há resumo simples, e a data de acesso vem do dia', () => {
    const pagina = paginaDoRegistro(base, ACESSO)
    expect(pagina).toContain('<meta name="description" content="Resumo fictício.">')
    expect(pagina).toContain('Acesso em: 14 dez. 2026.')
    expect(pagina).not.toContain('Em linguagem simples')
    expect(pagina).not.toContain('Palavras-chave')
  })

  it('sem texto (retirada aceita) a página continua com o registro e sem o artigo', () => {
    const pagina = paginaDoRegistro({ ...base, secoes: null }, ACESSO)
    expect(pagina).toContain('REQ/2026.00042')
    expect(pagina).not.toContain('<article')
  })

  it('o histórico liga as outras versões, marca a mostrada e mostra a nota da correção', () => {
    const versoes = [base.versoes[0], { numero: 2, publicadaEm: '2026-12-20T12:00:00.000Z', nota: 'Correção fictícia da tabela.' }].filter((v) => v !== undefined)
    const pagina = paginaDoRegistro({ ...base, versao: 2, versaoAtual: 2, versoes }, ACESSO)
    expect(pagina).toContain('<li><a href="/REQ/2026.00042.v1">Versão 1</a>, publicada em 13 de dezembro de 2026</li>')
    expect(pagina).toContain('<li>Versão 2 (esta), publicada em 20 de dezembro de 2026: Correção fictícia da tabela.</li>')
    expect(pagina).toContain('Versão corrigida em 20/12/2026: Correção fictícia da tabela.')
    expect(pagina).toContain('href="/REQ/2026.00042.v1">Ver a versão anterior.</a>')
  })

  it('a página de uma versão anterior avisa e liga a versão atual', () => {
    const versoes = [base.versoes[0], { numero: 2, publicadaEm: '2026-12-20T12:00:00.000Z', nota: 'Correção fictícia da tabela.' }].filter((v) => v !== undefined)
    const pagina = paginaDoRegistro({ ...base, versao: 1, versaoAtual: 2, situacao: 'corrigida', versoes }, ACESSO)
    expect(pagina).toContain('Esta é a versão 1')
    expect(pagina).toContain('<li><a href="/REQ/2026.00042">Versão 2</a>, publicada em 20 de dezembro de 2026: Correção fictícia da tabela.</li>')
    expect(pagina).not.toContain('Versão corrigida em')
  })

  it('retratação e retirada aparecem antes do texto, com data e motivo', () => {
    const retratada = paginaDoRegistro({ ...base, situacao: 'retratada', retratacao: { em: '2026-12-21T12:00:00.000Z', motivo: 'Dados fictícios inconsistentes' } }, ACESSO)
    expect(retratada).toContain('Esta publicação foi retratada em 21/12/2026. Motivo: Dados fictícios inconsistentes.')
    expect(retratada.indexOf('retratada em')).toBeLessThan(retratada.indexOf('<article'))
    const retirada = paginaDoRegistro({ ...base, situacao: 'retirada', secoes: null, retirada: { em: '2026-12-22T12:00:00.000Z', motivo: 'Pedido fictício' } }, ACESSO)
    expect(retirada).toContain('Retirado a pedido do autor em 22/12/2026. Motivo: Pedido fictício.')
    expect(retirada).not.toContain('<article')
  })
})

describe('página da revista e sitemap', () => {
  const revista = { sigla: 'RFT', nome: 'Revista Fictícia', descricao: 'Primeira linha.\nSegunda linha.', situacao: 'ativa', encerrada_em: null }

  it('mostra a descrição em parágrafos e "Carregar mais" quando há próxima página', () => {
    const pagina = paginaDaRevista(revista, { itens: [base], proxima: 2 }, 'https://app.teste')
    expect(pagina).toContain('<p>Primeira linha.</p><p>Segunda linha.</p>')
    expect(pagina).toContain('<a href="/REQ/2026.00042">Título fictício</a>')
    expect(pagina).toContain('REQ/2026.00042 · 13 de dezembro de 2026')
    expect(pagina).toContain('<a href="/revista/RFT?pagina=2">Carregar mais</a>')
    expect(pagina).not.toContain('Ainda não há publicações')
    expect(pagina).not.toContain('Revista encerrada')
  })

  it('revista encerrada mostra a data do encerramento (FL-016)', () => {
    const encerrada = { ...revista, situacao: 'encerrada', encerrada_em: new Date('2026-12-22T15:00:00Z') }
    const pagina = paginaDaRevista(encerrada, { itens: [base], proxima: null }, 'https://app.teste')
    expect(pagina).toContain('Revista encerrada em 22 de dezembro de 2026. As publicações continuam disponíveis.')
  })

  it('o sitemap lista registros e revistas com a data da última mudança', () => {
    const xml = sitemap({ registros: [{ sufixo: '2026.00042', updated_at: new Date('2026-12-13T12:00:00Z') }], revistas: [{ sigla: 'RFT', ultima: null }] }, 'https://app.teste')
    expect(xml).toContain('<url><loc>https://app.teste/REQ/2026.00042</loc><lastmod>2026-12-13</lastmod></url>')
    expect(xml).toContain('<url><loc>https://app.teste/revista/RFT</loc></url>')
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
  })
})

describe('cache das páginas (5 minutos)', () => {
  it('guarda por 5 minutos, gera de novo depois, não guarda o que não existe e esvazia ao limpar', async () => {
    let agora = 0
    let chamadas = 0
    const cache = new CachePaginas(() => agora)
    const gerar = async () => `v${++chamadas}`
    expect(await cache.ler('a', gerar)).toBe('v1')
    agora = VALIDADE_MS - 1
    expect(await cache.ler('a', gerar)).toBe('v1')
    agora = VALIDADE_MS
    expect(await cache.ler('a', gerar)).toBe('v2')
    cache.limpar()
    expect(await cache.ler('a', gerar)).toBe('v3')

    let existe = false
    const talvez = async () => (existe ? 'nasceu' : null)
    expect(await cache.ler('b', talvez)).toBeNull()
    existe = true
    expect(await cache.ler('b', talvez)).toBe('nasceu')
  })
})
