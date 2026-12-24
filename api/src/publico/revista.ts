// Página pública da revista (RF-028; FL-016) e sitemap (RNF-012). A lista vai da publicação mais nova para a mais
// antiga, com título, autores e registro; "Carregar mais" é um link para a página seguinte, sem script.
import { caminhoDaRevista, caminhoDoRegistro, dataPorExtenso, type PublicacaoResumo } from '@poc/compartilhado/publicacoes.ts'
import { documento, escapar, h, paragrafos } from './html.ts'

interface RevistaPublica {
  sigla: string
  nome: string
  descricao: string | null
  situacao: string
  encerrada_em: Date | null
}

interface Lista {
  itens: PublicacaoResumo[]
  proxima: number | null
}

const item = (p: PublicacaoResumo) =>
  h`<li><a href="${caminhoDoRegistro(p.sufixo)}">${p.titulo}</a><br><span>${p.autores.map((a) => a.nome).join('; ')}</span><br><span class="suave">${p.registro} · ${dataPorExtenso(p.publicadaEm)}</span></li>`

export function paginaDaRevista(r: RevistaPublica, lista: Lista, origem: string) {
  const endereco = new URL(caminhoDaRevista(r.sigla), origem).toString()
  const encerrada = r.encerrada_em ? h`<p class="faixa">Revista encerrada em ${dataPorExtenso(r.encerrada_em.toISOString())}. As publicações continuam disponíveis.</p>` : null
  const vazia = lista.itens.length === 0 ? h`<p>Ainda não há publicações nesta revista.</p>` : null
  const mais = lista.proxima ? h`<p><a href="${caminhoDaRevista(r.sigla)}?pagina=${lista.proxima}">Carregar mais</a></p>` : null
  return documento({
    titulo: r.nome,
    cabeca: h`<link rel="canonical" href="${endereco}"><meta property="og:title" content="${r.nome}"><meta property="og:url" content="${endereco}"><meta property="og:type" content="website">`,
    corpo: h`<h1>${r.nome}</h1>${encerrada}${r.descricao ? paragrafos(r.descricao) : null}<h2>Publicações</h2>${vazia}<ul class="lista">${lista.itens.map(item)}</ul>${mais}`,
  })
}

interface EnderecosSitemap {
  registros: { sufixo: string | null; updated_at: Date }[]
  revistas: { sigla: string; ultima: Date | string | null }[]
}

const dataIso = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : null)
// O endereço passa por escapar() e a data vem de dataIso() (AAAA-MM-DD); o Semgrep não enxerga isso (revisado na fase 8).
// nosemgrep: html-in-template-string
const url = (endereco: string, alterado: string | null) => `<url><loc>${escapar(endereco)}</loc>${alterado ? `<lastmod>${alterado}</lastmod>` : ''}</url>`

export function sitemap({ registros, revistas }: EnderecosSitemap, origem: string) {
  const linhas = [
    ...registros.map((r) => url(new URL(caminhoDoRegistro(r.sufixo ?? ''), origem).toString(), dataIso(r.updated_at))),
    ...revistas.map((r) => url(new URL(caminhoDaRevista(r.sigla), origem).toString(), dataIso(r.ultima))),
  ]
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${linhas.join('\n')}\n</urlset>\n`
}
