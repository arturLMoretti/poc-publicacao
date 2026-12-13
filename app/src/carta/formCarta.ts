// O formulário da carta de resposta (RF-013, RF-014): o texto da nova versão e uma resposta por ponto. As funções
// são puras: montam o formulário a partir da carta salva, o pedido para a API e os avisos das cinco checagens.
import { checarCarta, type AcaoResposta, type Aviso, type CartaEmEdicao } from '@poc/compartilhado/carta.ts'
import { PREFIXO_APARELHO } from '@/conta/aparelho'
import { palavrasDe } from '@/manuscritos/PassosRascunho'

export type TextoCarta = CartaEmEdicao['texto'] & { palavrasTexto: string }
export type RespostaForm = { ponto: string; acao: AcaoResposta | ''; texto: string; secao: string; trecho: string }
export type FormCarta = { texto: TextoCarta; respostas: RespostaForm[] }

export function formDaCarta(c: CartaEmEdicao): FormCarta {
  return {
    texto: { ...c.texto, palavrasTexto: c.texto.palavrasChave.join(', ') },
    respostas: c.pontos.map((p) => ({
      ponto: p.rotulo,
      acao: p.resposta?.acao ?? '',
      texto: p.resposta?.texto ?? '',
      secao: p.resposta?.secao ?? p.secao,
      trecho: p.resposta?.trecho ?? '',
    })),
  }
}

// Só vão as respostas com ação escolhida; seção e trecho só valem em "alterei".
export function respostasDoForm(f: FormCarta) {
  return f.respostas.flatMap((r) => {
    if (!r.acao) return []
    const alterei = r.acao === 'alterei'
    return [{ ponto: r.ponto, acao: r.acao, texto: r.texto, secao: alterei ? r.secao : null, trecho: alterei ? r.trecho : null }]
  })
}

export function pedidoDoForm(f: FormCarta) {
  const { titulo, resumo, palavrasTexto, declaracaoConflito, resumoSimples, secoes } = f.texto
  return {
    texto: { titulo, resumo, palavrasChave: palavrasDe(palavrasTexto), declaracaoConflito, resumoSimples, secoes: secoes.map((s) => ({ chave: s.chave, texto: s.texto })) },
    respostas: respostasDoForm(f),
  }
}

export function avisosDoForm(c: CartaEmEdicao, f: FormCarta): Aviso[] {
  return checarCarta({
    pontos: c.pontos.map((p) => ({ rotulo: p.rotulo, secao: p.secao, inicio: p.inicio, fim: p.fim })),
    respostas: respostasDoForm(f),
    antes: c.secoesAnteriores,
    depois: f.texto.secoes,
    rotulosAnteriores: c.rotulosAnteriores,
  })
}

// Em "alterei", o trecho tem de estar na seção da nova versão; a API recusa se não estiver.
export function trechoForaDaSecao(r: RespostaForm, secoes: TextoCarta['secoes']) {
  if (r.acao !== 'alterei' || !r.trecho.trim()) return false
  return !(secoes.find((s) => s.chave === r.secao)?.texto ?? '').includes(r.trecho.trim())
}

// Âncora de um ponto na página, para o aviso levar direto a ele.
export const ancoraPonto = (rotulo: string) => `ponto-${rotulo.replace('.', '-')}`

// O prefixo faz o resumo sair do navegador quando a sessão acaba (AM-014).
const chaveResumo = (id: string) => `${PREFIXO_APARELHO}resumo-mudancas:${id}`
export const resumoGuardado = (id: string) => window.localStorage.getItem(chaveResumo(id)) ?? ''
export const guardarResumo = (id: string, texto: string) => window.localStorage.setItem(chaveResumo(id), texto)
export const esquecerResumo = (id: string) => window.localStorage.removeItem(chaveResumo(id))
