// Rascunho do parecer (RF-010; FL-012): cada campo é guardado na API ao sair dele. Sem conexão, o rascunho fica neste
// aparelho e vai para a API quando a conexão voltar, como prometem a faixa "Sem conexão" e a mensagem do fluxo.
// A chave começa com "poc:" para sair do navegador quando a sessão acaba (AM-014).
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { meuParecerConferido as meuParecer, type MeuParecerConferido as MeuParecer } from '@poc/compartilhado/carta.ts'
import { recomendacao } from '@poc/compartilhado/revisao.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { PREFIXO_APARELHO } from '@/conta/aparelho'
import { useConectado } from '@/estados'

export type Campos = Pick<MeuParecer, 'resumoTrabalho' | 'pontosMaiores' | 'pontosMenores' | 'pontosFortes' | 'recomendacao' | 'notaEditor'>

const texto = z.string().nullable()
const camposGuardados = z.object({
  resumoTrabalho: texto,
  pontosMaiores: texto,
  pontosMenores: texto,
  pontosFortes: texto,
  recomendacao: recomendacao.nullable(),
  notaEditor: texto,
})

const chave = (id: string) => `${PREFIXO_APARELHO}parecer:${id}`

export function parecerGuardado(id: string): Campos | null {
  try {
    const lido = camposGuardados.safeParse(JSON.parse(window.localStorage.getItem(chave(id)) ?? 'null'))
    return lido.success ? lido.data : null
  } catch {
    return null
  }
}
export const guardarParecer = (id: string, campos: Campos) => window.localStorage.setItem(chave(id), JSON.stringify(campos))
export const esquecerParecer = (id: string) => window.localStorage.removeItem(chave(id))

const camposDe = (p: MeuParecer): Campos => ({
  resumoTrabalho: p.resumoTrabalho,
  pontosMaiores: p.pontosMaiores,
  pontosMenores: p.pontosMenores,
  pontosFortes: p.pontosFortes,
  recomendacao: p.recomendacao,
  notaEditor: p.notaEditor,
})

// Falha de rede (sem resposta da API) guarda no aparelho; recusa da API (4xx ou 5xx) mostra o motivo.
const semResposta = (e: unknown) => !(e instanceof ErroDaApi)

export function useRascunhoParecer(parecer: MeuParecer) {
  const id = parecer.manuscrito.id
  const conectado = useConectado()
  // Só os campos do parecer vão para a API: o resto do objeto (pontos, prazo, manuscrito) seria recusado (AM-012).
  const [campos, setCampos] = useState<Campos>(() => parecerGuardado(id) ?? camposDe(parecer))
  const [noAparelho, setNoAparelho] = useState(() => parecerGuardado(id) !== null)
  const [salvoEm, setSalvoEm] = useState(parecer.salvoEm)
  const [erro, setErro] = useState<string[] | null>(null)

  const salvar = useCallback(async (novos: Campos) => {
    setErro(null)
    if (!navigator.onLine) {
      guardarParecer(id, novos)
      setNoAparelho(true)
      return
    }
    try {
      setSalvoEm((await pedir(meuParecer, 'PUT', `/api/manuscritos/${id}/parecer`, novos)).salvoEm)
      esquecerParecer(id)
      setNoAparelho(false)
    } catch (e) {
      if (semResposta(e)) {
        guardarParecer(id, novos)
        setNoAparelho(true)
      } else setErro(mensagemDeErro(e))
      throw e
    }
  }, [id])

  // A conexão voltou (ou a tela abriu) com rascunho guardado aqui: manda para a API.
  useEffect(() => {
    const enviarGuardado = () => {
      const guardado = navigator.onLine ? parecerGuardado(id) : null
      if (guardado) void salvar(guardado).catch(() => undefined)
    }
    addEventListener('online', enviarGuardado)
    const inicio = setTimeout(enviarGuardado, 0)
    return () => {
      removeEventListener('online', enviarGuardado)
      clearTimeout(inicio)
    }
  }, [id, salvar])

  return { campos, setCampos, salvar, salvoEm, noAparelho, erro, conectado }
}
