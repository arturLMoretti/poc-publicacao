// Cache em memória das páginas públicas, por 5 minutos (ADR-002, RNF-001). Publicar limpa tudo: a página nova da
// revista e o sitemap aparecem na hora. A VM tem uma API só, então não há outro processo para avisar.
export const VALIDADE_MS = 5 * 60 * 1000

interface Entrada {
  valor: string
  expiraEm: number
}

export class CachePaginas {
  private readonly entradas = new Map<string, Entrada>()
  private readonly agora: () => number

  constructor(agora: () => number = Date.now) {
    this.agora = agora
  }

  async ler(chave: string, gerar: () => Promise<string | null>): Promise<string | null> {
    const guardada = this.entradas.get(chave)
    if (guardada && guardada.expiraEm > this.agora()) return guardada.valor
    const valor = await gerar()
    // Página que não existe não fica guardada: o registro pode nascer no minuto seguinte.
    if (valor === null) this.entradas.delete(chave)
    else this.entradas.set(chave, { valor, expiraEm: this.agora() + VALIDADE_MS })
    return valor
  }

  limpar() {
    this.entradas.clear()
  }
}
