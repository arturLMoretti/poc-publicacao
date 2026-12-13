// Número do sino no menu: lido ao abrir cada tela e quando a Atividade marca avisos como lidos.
import { useEffect, useState } from 'react'
import { contagemAvisos } from '@poc/compartilhado/avisos.ts'
import { pedir } from '@/api'

export const EVENTO_AVISOS_LIDOS = 'avisos-lidos'

export function avisarQueLeu() {
  window.dispatchEvent(new Event(EVENTO_AVISOS_LIDOS))
}

export function useNaoLidos(chave: string) {
  const [naoLidos, setNaoLidos] = useState(0)
  useEffect(() => {
    let ativo = true
    // Se a contagem falhar, o sino só fica sem número: a tela de Atividade mostra o erro.
    const ler = () => void pedir(contagemAvisos, 'GET', '/api/avisos/nao-lidos').then((r) => ativo && setNaoLidos(r.naoLidos), () => undefined)
    ler()
    window.addEventListener(EVENTO_AVISOS_LIDOS, ler)
    return () => {
      ativo = false
      window.removeEventListener(EVENTO_AVISOS_LIDOS, ler)
    }
  }, [chave])
  return naoLidos
}
