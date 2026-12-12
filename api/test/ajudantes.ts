// Ajudantes dos testes da API: servidor com banco de teste e logs capturados.
import { Writable } from 'node:stream'
import { inject } from 'vitest'
import { criarBanco, type Banco } from '../src/banco.ts'
import { criarServidor } from '../src/servidor.ts'

export const ORIGEM = 'https://app.teste'

export function bancoDeTeste(): Banco {
  return criarBanco(inject('urlApi'))
}

// Guarda cada linha de log que a API escreveu, para os testes procurarem dado pessoal (AM-022).
export function capturarLogs() {
  const linhas: string[] = []
  const destino = new Writable({
    write(pedaco, _codificacao, pronto) {
      linhas.push(String(pedaco))
      pronto()
    },
  })
  return { destino, texto: () => linhas.join('') }
}

export async function servidorDeTeste(banco: Banco, destinoLog?: Writable) {
  return criarServidor({ config: { ORIGEM_APP: ORIGEM, NIVEL_LOG: destinoLog ? 'info' : 'silent' }, banco, destinoLog })
}
