// Rascunho do novo manuscrito sem conexão (FL-001, passos 2 e 3: "Rascunho salvo no aparelho"; estados comuns:
// "Rascunhos continuam salvos no aparelho"). Sem conexão, ou quando a API não responde, o formulário fica neste
// aparelho e vai para a API quando a conexão volta ou a tela abre de novo com conexão.
// A chave começa com "poc:" para sair do navegador quando a sessão acaba (AM-014) e leva o id de quem escreve, para
// que outra pessoa que entre no mesmo aparelho nunca leia nem envie o rascunho de outra.
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { manuscrito as esquemaManuscrito, rascunhoSalvo } from '@poc/compartilhado/manuscritos.ts'
import { ErroDaApi, mensagemDeErro, pedir } from '@/api'
import { PREFIXO_APARELHO } from '@/conta/aparelho'
import { useSessao } from '@/conta/sessao'
import { palavrasDe, type FormRascunho } from './PassosRascunho'

const formGuardado = rascunhoSalvo.extend({ palavrasTexto: z.string() })

const chave = (pessoa: string, id: string) => `${PREFIXO_APARELHO}manuscrito:${pessoa}:${id}`

export function manuscritoGuardado(pessoa: string, id: string): FormRascunho | null {
  try {
    const lido = formGuardado.safeParse(JSON.parse(window.localStorage.getItem(chave(pessoa, id)) ?? 'null'))
    return lido.success ? lido.data : null
  } catch {
    return null
  }
}
export const guardarManuscrito = (pessoa: string, id: string, form: FormRascunho) =>
  window.localStorage.setItem(chave(pessoa, id), JSON.stringify(form))
export const esquecerManuscrito = (pessoa: string, id: string) => window.localStorage.removeItem(chave(pessoa, id))

// O que vai para a API: o formulário sem o campo de texto das palavras-chave.
export function paraApi({ palavrasTexto, ...resto }: FormRascunho) {
  return { ...resto, palavrasChave: palavrasDe(palavrasTexto), secoes: resto.secoes.map((s) => ({ chave: s.chave, texto: s.texto })) }
}

// Falha de rede (sem resposta da API) guarda no aparelho; recusa da API (4xx ou 5xx) mostra o motivo.
const semResposta = (e: unknown) => !(e instanceof ErroDaApi)

// Quem está escrevendo. As telas dos passos só abrem com sessão (ExigeSessao), então o id sempre existe aqui.
export const usePessoa = () => useSessao().eu?.id ?? ''

export function useRascunhoNoAparelho(id: string) {
  const pessoa = usePessoa()
  const [noAparelho, setNoAparelho] = useState(() => manuscritoGuardado(pessoa, id) !== null)
  const [erroAoEnviarGuardado, setErro] = useState<string[]>([])

  const guardar = useCallback((form: FormRascunho) => {
    guardarManuscrito(pessoa, id, form)
    setNoAparelho(true)
  }, [pessoa, id])

  // Grava na API. Sem conexão ou sem resposta, guarda aqui. Devolve true só quando o rascunho chegou à API.
  const salvar = useCallback(async (form: FormRascunho) => {
    if (!navigator.onLine) {
      guardar(form)
      return false
    }
    try {
      await pedir(esquemaManuscrito, 'PUT', `/api/manuscritos/${id}/rascunho`, paraApi(form))
    } catch (e) {
      if (!semResposta(e)) throw e
      guardar(form)
      return false
    }
    esquecerManuscrito(pessoa, id)
    setNoAparelho(false)
    setErro([])
    return true
  }, [guardar, pessoa, id])

  // Cada mudança feita sem conexão já fica no aparelho, para não se perder se a página fechar.
  const mudouSemConexao = useCallback((form: FormRascunho) => {
    if (!navigator.onLine) guardar(form)
  }, [guardar])

  // A conexão voltou (ou a tela abriu) com rascunho guardado aqui: manda para a API.
  useEffect(() => {
    const enviarGuardado = () => {
      const guardado = navigator.onLine ? manuscritoGuardado(pessoa, id) : null
      if (guardado) void salvar(guardado).catch((e: unknown) => setErro(mensagemDeErro(e)))
    }
    addEventListener('online', enviarGuardado)
    const inicio = setTimeout(enviarGuardado, 0)
    return () => {
      removeEventListener('online', enviarGuardado)
      clearTimeout(inicio)
    }
  }, [pessoa, id, salvar])

  return { noAparelho, salvar, mudouSemConexao, erroAoEnviarGuardado }
}
