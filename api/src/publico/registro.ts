// Página do registro (RF-020, RF-021, RF-024; FL-015): aberta a qualquer pessoa, sem React, com o registro em
// destaque, metadados, resumos, texto, histórico de versões, como citar e compartilhar. As metatags citation_*
// servem ao Google Acadêmico (RNF-012) e as Open Graph à prévia do link em rede social (RF-024).
import { citacaoAbnt, citacaoApa } from '@poc/compartilhado/citacao.ts'
import { avisoDeRetirada, avisoDeRetratacao, notaDaCorrecao } from '@poc/compartilhado/correcao.ts'
import { caminhoDaRevista, caminhoDaVersao, caminhoDoRegistro, dataPorExtenso, diaDaPublicacao, type Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { cortar, documento, h, type Html, licencaLegivel, paragrafos } from './html.ts'

const meta = (nome: string, conteudo: string | null | undefined) => (conteudo ? h`<meta name="${nome}" content="${conteudo}">` : null)
const og = (propriedade: string, conteudo: string) => h`<meta property="${propriedade}" content="${conteudo}">`
const doisDigitos = (n: number) => String(n).padStart(2, '0')

function metatags(p: Publicacao): Html {
  const { ano, mes, dia } = diaDaPublicacao(p.publicadaEm)
  const descricao = cortar(p.resumoSimples ?? p.resumo ?? p.titulo)
  return h`<link rel="canonical" href="${p.endereco}">${meta('description', descricao)}
${meta('citation_title', p.titulo)}${p.autores.map((a) => [meta('citation_author', a.nome), meta('citation_author_institution', a.afiliacao), meta('citation_author_orcid', a.orcid)])}
${meta('citation_publication_date', `${ano}/${doisDigitos(mes)}/${doisDigitos(dia)}`)}${meta('citation_journal_title', p.revista.nome)}
${meta('citation_abstract_html_url', p.endereco)}${meta('citation_doi', p.doi)}${meta('citation_keywords', p.palavrasChave.join('; '))}${meta('citation_language', 'pt')}
${og('og:type', 'article')}${og('og:title', p.titulo)}${og('og:description', `${p.revista.nome} · ${descricao}`)}${og('og:site_name', p.revista.nome)}${og('og:url', p.endereco)}${og('og:locale', 'pt_BR')}
${meta('twitter:card', 'summary')}${meta('twitter:title', p.titulo)}${meta('twitter:description', descricao)}`
}

function autores(p: Publicacao) {
  return h`<ul class="autores">${p.autores.map(
    (a) => h`<li>${a.nome}${a.afiliacao ? h` <span class="suave">· ${a.afiliacao}</span>` : null}${a.orcid ? h` · <a href="https://orcid.org/${a.orcid}" rel="noopener">ORCID ${a.orcid}</a>` : null}</li>`,
  )}</ul>`
}

function dados(p: Publicacao) {
  const licenca = licencaLegivel(p.licenca)
  return h`<dl class="dados">
<dt>Revista</dt><dd><a href="${caminhoDaRevista(p.revista.sigla)}">${p.revista.nome}</a></dd>
<dt>Publicado em</dt><dd>${dataPorExtenso(p.publicadaEm)}</dd>
<dt>Versão</dt><dd>${p.versao}</dd>
<dt>Licença</dt><dd>${licenca.endereco ? h`<a href="${licenca.endereco}" rel="license noopener">${licenca.rotulo}</a>` : licenca.rotulo}</dd>
</dl>`
}

// O DOI, quando existir, aparece sem tirar o registro do lugar (RF-020; FL-015).
function cabecalho(p: Publicacao) {
  const doi = p.doi ? h`<p>DOI: <a href="https://doi.org/${p.doi}">${p.doi}</a> · Registro original: ${p.registro}</p>` : null
  return h`<p class="registro">Registro <strong>${p.registro}</strong></p>${doi}<h1>${p.titulo}</h1>${autores(p)}${dados(p)}`
}

function resumos(p: Publicacao) {
  return h`${p.resumoSimples ? h`<section aria-labelledby="t-simples"><h2 id="t-simples">Em linguagem simples</h2>${paragrafos(p.resumoSimples)}</section>` : null}
${p.resumo ? h`<section aria-labelledby="t-resumo"><h2 id="t-resumo">Resumo</h2>${paragrafos(p.resumo)}${p.palavrasChave.length > 0 ? h`<p class="suave">Palavras-chave: ${p.palavrasChave.join(', ')}</p>` : null}</section>` : null}`
}

function citar(p: Publicacao, agora: Date) {
  const botao = (formato: 'abnt' | 'apa', rotulo: string) =>
    h`<button type="button" data-copiar="cit-${formato}" data-mensagem="Citação copiada." data-registro="${p.sufixo}" data-formato="${formato}" hidden>${rotulo}</button>`
  return h`<section class="acoes" aria-labelledby="t-citar"><h2 id="t-citar">Como citar</h2>
<div class="caixa"><p class="suave">ABNT</p><p id="cit-abnt">${citacaoAbnt(p, agora)}</p>${botao('abnt', 'Copiar ABNT')}</div>
<div class="caixa"><p class="suave">APA</p><p id="cit-apa">${citacaoApa(p)}</p>${botao('apa', 'Copiar APA')}</div>
<p>Baixar referência: <a href="/REQ/${p.sufixo}.bib" download>BibTeX</a> · <a href="/REQ/${p.sufixo}.ris" download>RIS</a></p></section>`
}

function compartilhar(p: Publicacao) {
  return h`<section class="acoes" aria-labelledby="t-compartilhar"><h2 id="t-compartilhar">Compartilhar</h2>
<p>Endereço permanente: <span id="endereco">${p.endereco}</span></p>
<button type="button" id="compartilhar" data-titulo="${p.titulo}" data-registro="${p.sufixo}" hidden>Compartilhar</button></section>`
}

// Avisos antes do texto (RF-023, RF-033; FL-010): retirada, retratação, versão anterior e correção, nessa ordem.
function avisos(p: Publicacao) {
  const versao = p.versoes.find((v) => v.numero === p.versao)
  const anterior = versao?.nota && p.versao > 1 ? h` <a href="${caminhoDaVersao(p.sufixo, p.versao - 1)}">Ver a versão anterior.</a>` : null
  return h`${p.retirada ? h`<p class="alerta" role="note">${avisoDeRetirada(p.retirada)}</p>` : null}
${p.retratacao ? h`<p class="alerta" role="note">${avisoDeRetratacao(p.retratacao)}</p>` : null}
${p.versao !== p.versaoAtual && versao ? h`<p class="faixa">Esta é a versão ${p.versao}, publicada em ${dataPorExtenso(versao.publicadaEm)}. <a href="${caminhoDoRegistro(p.sufixo)}">Ver a versão atual.</a></p>` : null}
${versao?.nota ? h`<p class="faixa">${notaDaCorrecao(versao.publicadaEm, versao.nota)}${anterior}</p>` : null}`
}

function texto(p: Publicacao) {
  if (!p.secoes) return null
  return h`<article aria-label="Texto completo">${p.secoes.filter((s) => s.texto.trim() !== '').map((s) => h`<h2>${s.titulo}</h2>${paragrafos(s.texto)}`)}</article>`
}

function historico(p: Publicacao) {
  return h`<section aria-labelledby="t-versoes"><h2 id="t-versoes">Versões publicadas</h2><ol>${p.versoes.map(
    (v) => {
      const rotulo = `Versão ${v.numero}`
      const destino = v.numero === p.versaoAtual ? caminhoDoRegistro(p.sufixo) : caminhoDaVersao(p.sufixo, v.numero)
      const nome = v.numero === p.versao ? h`${rotulo} (esta)` : h`<a href="${destino}">${rotulo}</a>`
      return h`<li>${nome}, publicada em ${dataPorExtenso(v.publicadaEm)}${v.nota ? h`: ${v.nota}` : null}</li>`
    },
  )}</ol></section>`
}

export function paginaDoRegistro(p: Publicacao, agora = new Date()) {
  return documento({
    titulo: `${p.titulo} · ${p.registro}`,
    cabeca: metatags(p),
    corpo: h`${cabecalho(p)}${avisos(p)}${resumos(p)}${compartilhar(p)}${citar(p, agora)}${texto(p)}${historico(p)}<p id="aviso" role="status" aria-live="polite"></p>`,
  })
}
