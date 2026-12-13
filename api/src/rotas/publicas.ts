// Páginas públicas montadas no servidor (ADR-002; RF-020, RF-021, RF-024, RF-028; FL-015, FL-016): página do
// registro, arquivos BibTeX e RIS, página da revista e sitemap. Abertas a quem não tem conta, com cache de 5 minutos.
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import type { FastifyReply } from 'fastify'
import { z } from 'zod'
import { arquivoRis, bibtex } from '@poc/compartilhado/citacao.ts'
import { codigoDe } from '@poc/compartilhado/publicacoes.ts'
import { SIGLA } from '@poc/compartilhado/revistas.ts'
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { enderecosDoSitemap, lerPublicacao, lerRevistaPublica, listarDaRevista } from '../publicacao/leitura.ts'
import { contarNoRegistro, ehRobo, origemDe } from '../metricas/contar.ts'
import { resumoDoErro } from '../erros.ts'
import { paginaDeErro } from '../publico/html.ts'
import { CSS, JS } from '../publico/recursos.ts'
import { paginaDoRegistro } from '../publico/registro.ts'
import { paginaDaRevista, sitemap } from '../publico/revista.ts'
import { consultaPagina } from './publicacoes.ts'

const tags = ['páginas públicas']
// 2026.00042, com .bib ou .ris para os arquivos de referência, ou .v1, .v2... para uma versão anterior (RF-023).
// Em duas expressões simples, sem grupo repetido dentro de grupo opcional.
const SUFIXO = /^\d{4}\.\d{5}$/
const VERSAO = /^\.v(\d{1,3})$/

function lerArquivo(arquivo: string): { sufixo: string; formato?: 'bib' | 'ris'; numero?: number } {
  const sufixo = arquivo.slice(0, 10)
  const resto = arquivo.slice(10)
  if (!SUFIXO.test(sufixo)) return { sufixo: '' }
  if (resto === '') return { sufixo }
  if (resto === '.bib' || resto === '.ris') return { sufixo, formato: resto === '.bib' ? 'bib' : 'ris' }
  const versao = VERSAO.exec(resto)?.[1]
  return versao === undefined ? { sufixo: '' } : { sufixo, numero: Number(versao) }
}
const CINCO_MINUTOS = 'public, max-age=300'

const TIPOS = {
  html: 'text/html; charset=utf-8',
  bib: 'application/x-bibtex; charset=utf-8',
  ris: 'application/x-research-info-systems; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
} as const

const enviar = (resposta: FastifyReply, tipo: keyof typeof TIPOS, corpo: string) =>
  // eslint-disable-next-line security/detect-object-injection -- tipo só pode ser uma das chaves fixas de TIPOS
  resposta.header('content-type', TIPOS[tipo]).header('cache-control', CINCO_MINUTOS).send(corpo)

const naoEncontrado = (resposta: FastifyReply, titulo: string, mensagem: string) =>
  resposta.status(404).header('content-type', TIPOS.html).send(paginaDeErro(titulo, mensagem))

export function rotasPublicas(ctx: ContextoApi): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/REQ/:arquivo', {
      schema: { summary: 'Página do registro, ou o arquivo BibTeX ou RIS com .bib e .ris no fim', tags, params: z.object({ arquivo: z.string().max(40) }) },
    }, async (pedido, resposta) => {
      const { sufixo, formato, numero } = lerArquivo(pedido.params.arquivo)
      // A chave é o registro, o formato e a versão, nunca o endereço pedido: um parâmetro a mais não cria outra entrada.
      const corpo = await ctx.paginas.ler(`/REQ/${sufixo}.${formato ?? 'html'}.${numero ?? 'atual'}`, async () => {
        const p = sufixo ? await lerPublicacao(ctx.banco, sufixo, ctx.origemApp, numero) : null
        if (!p) return null
        if (formato === 'bib') return bibtex(p)
        if (formato === 'ris') return arquivoRis(p)
        return paginaDoRegistro(p)
      })
      if (corpo === null) {
        const codigo = codigoDe(pedido.params.arquivo)
        return naoEncontrado(resposta, 'Registro não encontrado', `Não encontramos uma publicação com o registro ${codigo}. Confira se o código está completo, como REQ/2026.00042.`)
      }
      // Conta a abertura e o download da referência (ADR-008). Robôs de busca não contam; falha na contagem não tira a página do ar.
      if (!ehRobo(pedido.headers['user-agent'])) {
        const evento = formato ? { tipo: 'citacao_copiada' as const, detalhe: formato } : { tipo: 'registro_aberto' as const, detalhe: origemDe(pedido.headers.referer, ctx.origemApp) }
        await contarNoRegistro(ctx.banco, sufixo, evento).catch((erro: unknown) => pedido.log.error(resumoDoErro(erro), 'métrica do registro não gravada'))
      }
      if (formato) resposta.header('content-disposition', `attachment; filename="REQ-${sufixo}.${formato}"`)
      return enviar(resposta, formato === 'bib' || formato === 'ris' ? formato : 'html', corpo)
    })

    app.get('/revista/:sigla', {
      schema: { summary: 'Página pública da revista com as publicações, da mais nova para a mais antiga', tags, params: z.object({ sigla: z.string().max(20) }), querystring: consultaPagina },
    }, async (pedido, resposta) => {
      const sigla = pedido.params.sigla.toUpperCase()
      const corpo = await ctx.paginas.ler(`/revista/${sigla}?pagina=${pedido.query.pagina}`, async () => {
        const revista = SIGLA.test(sigla) ? await lerRevistaPublica(ctx.banco, sigla) : undefined
        if (!revista) return null
        const lista = await listarDaRevista(ctx.banco, revista.id, pedido.query.pagina)
        // Página além da última não existe: assim o cache só guarda páginas com conteúdo.
        if (pedido.query.pagina > 1 && lista.itens.length === 0) return null
        return paginaDaRevista(revista, lista, ctx.origemApp)
      })
      if (corpo === null) return naoEncontrado(resposta, 'Revista não encontrada', 'Não encontramos esta revista ou esta página da lista. Confira o endereço.')
      return enviar(resposta, 'html', corpo)
    })

    app.get('/sitemap.xml', { schema: { summary: 'Sitemap com as páginas dos registros e das revistas', tags } }, async (_pedido, resposta) => {
      const corpo = await ctx.paginas.ler('/sitemap.xml', async () => sitemap(await enderecosDoSitemap(ctx.banco), ctx.origemApp))
      return enviar(resposta, 'xml', corpo ?? '')
    })

    app.get('/api/publico/pagina.css', { schema: { hide: true } }, async (_pedido, resposta) => enviar(resposta, 'css', CSS))
    app.get('/api/publico/pagina.js', { schema: { hide: true } }, async (_pedido, resposta) => enviar(resposta, 'js', JS))
  }
}
