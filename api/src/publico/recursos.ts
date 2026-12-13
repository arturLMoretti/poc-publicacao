// Estilo e script das páginas públicas (ADR-002). Ficam em arquivo à parte porque o CSP do Caddy não aceita estilo
// nem script dentro do HTML. O script só copia a citação e abre o compartilhar do aparelho (RF-021, RF-024; FL-015):
// sem ele a página continua completa, e os botões que dependem dele ficam escondidos.

export const CSS = `:root{color-scheme:light dark;--fundo:#fff;--texto:#1c1c1e;--suave:#5f6368;--borda:#d9d9de;--destaque:#0b5cad;--alerta:#b3261e}
@media (prefers-color-scheme:dark){:root{--fundo:#121214;--texto:#ececf0;--suave:#a4a4ad;--borda:#3a3a40;--destaque:#7db3ff;--alerta:#ff8a80}}
*{box-sizing:border-box}
body{margin:0;background:var(--fundo);color:var(--texto);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main,.topo{max-width:46rem;margin:0 auto;padding:1rem 1.25rem}
.topo{border-bottom:1px solid var(--borda);font-size:.95rem}
a{color:var(--destaque)}
h1{font-size:1.75rem;line-height:1.25;margin:.5rem 0 1rem}
h2{font-size:1.2rem;margin:2rem 0 .5rem}
.registro{font-size:1.1rem;margin:1rem 0 0}
.registro strong{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:1.25rem}
.suave,.dados dt{color:var(--suave)}
.autores{list-style:none;padding:0;margin:0 0 1rem}
.autores li{margin:.25rem 0}
.dados{display:grid;grid-template-columns:max-content 1fr;gap:.25rem 1rem;margin:0}
.dados dd{margin:0}
.caixa{border:1px solid var(--borda);border-radius:.5rem;padding:.75rem 1rem;margin:.75rem 0}
.faixa{border-left:4px solid var(--destaque);padding:.5rem 1rem;margin:1rem 0}
.alerta{border-left:4px solid var(--alerta);padding:.5rem 1rem;margin:1rem 0;font-weight:600}
.lista{list-style:none;padding:0}
.lista li{border-bottom:1px solid var(--borda);padding:.75rem 0}
button{font:inherit;padding:.4rem .9rem;border:1px solid var(--borda);border-radius:.4rem;background:transparent;color:inherit;cursor:pointer}
button:focus-visible,a:focus-visible{outline:3px solid var(--destaque);outline-offset:2px}
[hidden]{display:none!important}
@media print{.topo,button,.acoes{display:none}}
`

export const JS = `(function () {
  var aviso = document.getElementById('aviso')
  function dizer(texto) { if (aviso) aviso.textContent = texto }
  function selecionar(alvo) {
    var faixa = document.createRange()
    faixa.selectNodeContents(alvo)
    var selecao = window.getSelection()
    if (selecao) { selecao.removeAllRanges(); selecao.addRange(faixa) }
  }
  function copiar(alvo, mensagem) {
    var texto = (alvo.textContent || '').trim()
    var falhou = function () { selecionar(alvo); dizer('Não deu para copiar. O texto está selecionado; use Ctrl+C.') }
    if (!navigator.clipboard) return falhou()
    return navigator.clipboard.writeText(texto).then(function () { dizer(mensagem) }, falhou)
  }
  document.querySelectorAll('[data-copiar]').forEach(function (botao) {
    var alvo = document.getElementById(botao.getAttribute('data-copiar'))
    if (!alvo) return
    botao.hidden = false
    botao.addEventListener('click', function () { copiar(alvo, botao.getAttribute('data-mensagem') || 'Copiado.') })
  })
  var compartilhar = document.getElementById('compartilhar')
  var endereco = document.getElementById('endereco')
  if (compartilhar && endereco) {
    compartilhar.hidden = false
    compartilhar.addEventListener('click', function () {
      var url = (endereco.textContent || '').trim()
      if (navigator.share) {
        return navigator.share({ title: compartilhar.getAttribute('data-titulo') || document.title, url: url }).catch(function () {})
      }
      return copiar(endereco, 'Link copiado.')
    })
  }
})()
`
