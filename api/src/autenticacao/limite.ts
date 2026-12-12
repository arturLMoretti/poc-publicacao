// Limite de tentativas de login (AM-001): depois de 5 falhas em 15 minutos, no mesmo e-mail ou no mesmo endereço,
// os pedidos seguintes recebem 429 até a janela passar. Só falhas contam, para uma rede de universidade com muita
// gente atrás do mesmo endereço não ficar presa por logins certos.
// Fica só na memória da API e as chaves são guardadas como hash: nem o e-mail nem o IP ficam escritos (decisão 3).
import { hashToken } from './tokens.ts'

const QUINZE_MINUTOS = 15 * 60 * 1000
const LIMPAR_ACIMA_DE = 10_000

export class LimiteTentativas {
  readonly #falhas = new Map<string, number[]>()
  readonly #maximo: number
  readonly #janela: number
  readonly #agora: () => number

  constructor({ maximo = 5, janela = QUINZE_MINUTOS, agora = Date.now } = {}) {
    this.#maximo = maximo
    this.#janela = janela
    this.#agora = agora
  }

  bloqueado(chaves: string[]): boolean {
    return chaves.some((chave) => this.#recentes(hashToken(chave)).length >= this.#maximo)
  }

  registrarFalha(chaves: string[]) {
    if (this.#falhas.size > LIMPAR_ACIMA_DE) this.#limparVencidas()
    for (const chave of chaves.map(hashToken)) this.#falhas.set(chave, [...this.#recentes(chave), this.#agora()])
  }

  // Depois de um login certo, o e-mail volta a ter as 5 tentativas; o endereço continua contando.
  esquecer(chave: string) {
    this.#falhas.delete(hashToken(chave))
  }

  // Executa a tentativa: barra se já passou do limite e conta a falha quando ela lança erro.
  async tentar<T>(chaves: string[], tentativa: () => Promise<T>, aoBarrar: () => Error): Promise<T> {
    if (this.bloqueado(chaves)) throw aoBarrar()
    try {
      return await tentativa()
    } catch (erro) {
      this.registrarFalha(chaves)
      throw erro
    }
  }

  #recentes(chave: string): number[] {
    const agora = this.#agora()
    return (this.#falhas.get(chave) ?? []).filter((t) => agora - t < this.#janela)
  }

  #limparVencidas() {
    for (const chave of this.#falhas.keys()) {
      if (this.#recentes(chave).length === 0) this.#falhas.delete(chave)
    }
  }
}
