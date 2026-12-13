// Calcula a comparação no Web Worker; onde não há Worker (testes, navegador antigo), calcula direto.
import { useEffect, useState } from 'react'
import { compararBlocos, type Bloco, type BlocoComparado } from './diferencas'

function calcular(antes: Bloco[], depois: Bloco[]): Promise<BlocoComparado[]> {
  if (typeof Worker === 'undefined') return Promise.resolve(compararBlocos(antes, depois))
  return new Promise((resolver, rejeitar) => {
    const w = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<BlocoComparado[]>) => {
      resolver(e.data)
      w.terminate()
    }
    w.onerror = () => {
      w.terminate()
      rejeitar(new Error('comparação falhou'))
    }
    w.postMessage({ antes, depois })
  })
}

export function useComparacao(antes: Bloco[] | undefined, depois: Bloco[] | undefined) {
  const [resultado, setResultado] = useState<{ de: Bloco[]; para: Bloco[]; blocos: BlocoComparado[] } | null>(null)
  useEffect(() => {
    if (!antes || !depois) return
    let valido = true
    // Se o Worker falhar, a comparação roda direto na tela.
    void calcular(antes, depois)
      .catch(() => compararBlocos(antes, depois))
      .then((blocos) => {
        if (valido) setResultado({ de: antes, para: depois, blocos })
      })
    return () => {
      valido = false
    }
  }, [antes, depois])
  return resultado && resultado.de === antes && resultado.para === depois ? resultado.blocos : null
}
