// Web Worker da comparação (ADR-007): o cálculo fica fora da tela para o texto longo não travar a página.
import { compararBlocos, type Bloco } from './diferencas'

export type PedidoComparacao = { antes: Bloco[]; depois: Bloco[] }

export function responder(evento: MessageEvent<PedidoComparacao>, enviar: (r: unknown) => void) {
  enviar(compararBlocos(evento.data.antes, evento.data.depois))
}

self.onmessage = (evento: MessageEvent<PedidoComparacao>) => responder(evento, (r) => self.postMessage(r))
