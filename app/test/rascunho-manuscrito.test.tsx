// Rascunho do novo manuscrito sem conexão (FL-001, passos 2 e 3 "Rascunho salvo no aparelho"; estados comuns
// "Sem conexão") e limpeza do que fica no navegador quando a sessão acaba (AM-014).
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MODELO_SECOES } from '@poc/compartilhado/manuscritos.ts'
import { esquecerDadosDoAparelho } from '@/conta/aparelho'
import { esquecerManuscrito, guardarManuscrito, manuscritoGuardado } from '@/manuscritos/rascunhoManuscrito'
import { clicar, emRota, erro, logado, membro, preencher, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000d1'
const OUTRA = '00000000-0000-4000-8000-000000000009'
const dia = '2026-12-02T15:00:00.000Z'
const rascunho = {
  titulo: 'Adsorção fictícia em zeólita',
  resumo: null,
  palavrasChave: [],
  licenca: 'CC-BY-4.0',
  declaracaoConflito: null,
  resumoSimples: null,
  secoes: MODELO_SECOES.map((s) => ({ ...s, texto: '' })),
  autores: [{ nome: membro.nome, afiliacao: null, orcid: null, eu: true }],
}
const emRascunho = {
  id: ID, titulo: rascunho.titulo, revista: { sigla: 'RQ', nome: revistaRq.nome }, etapa: 'rascunho', etapaDesde: dia,
  prazoEm: null, versaoAtual: 0, atualizadoEm: dia, meuPapel: 'autor', rascunho, cienciaDadosPublicosEm: null, versoes: [], eventos: [],
}
const form = (introducao: string) => ({
  ...rascunho,
  palavrasTexto: '',
  secoes: rascunho.secoes.map((s) => (s.chave === 'introducao' ? { ...s, texto: introducao } : s)),
})
const SALVO_AQUI = 'Salvo neste aparelho. Enviamos quando a conexão voltar.'

function api(extra: Record<string, Parameters<typeof simularApi>[0][string]> = {}) {
  return simularApi({
    'GET /api/eu': logado(membro),
    'GET /api/revistas/RQ': { corpo: revistaRq },
    [`GET /api/manuscritos/${ID}`]: { corpo: emRascunho },
    [`PUT /api/manuscritos/${ID}/rascunho`]: { corpo: emRascunho },
    ...extra,
  })
}
const semRede = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
const introducaoNaApi = (p: { metodo: string; corpo: unknown }[]) =>
  (p.filter((x) => x.metodo === 'PUT').at(-1)?.corpo as { secoes: { chave: string; texto: string }[] } | undefined)
    ?.secoes.find((s) => s.chave === 'introducao')?.texto

afterEach(() => window.localStorage.clear())

describe('rascunho do manuscrito sem conexão (FL-001)', () => {
  it('sem conexão guarda cada mudança no aparelho, segue nos passos, não envia e manda à API quando a conexão volta', async () => {
    const rede = semRede()
    const pedidos = api()
    emRota(`/r/RQ/submeter/${ID}`)
    await screen.findByRole('heading', { name: 'Texto em seções' })
    preencher('Introdução', 'Escrita sem rede.')
    expect(manuscritoGuardado(membro.id, ID)?.secoes.find((s) => s.chave === 'introducao')?.texto).toBe('Escrita sem rede.')
    expect(screen.getByText(SALVO_AQUI)).toBeInTheDocument()

    clicar('Continuar')
    expect(await screen.findByRole('heading', { name: 'Dados de publicação' })).toBeInTheDocument()
    preencher('Palavras-chave', 'adsorção, zeólita, PSA')
    clicar('Salvar rascunho')
    await waitFor(() => expect(manuscritoGuardado(membro.id, ID)?.palavrasTexto).toBe('adsorção, zeólita, PSA'))
    expect(screen.queryByText('Rascunho salvo.')).not.toBeInTheDocument()
    clicar('Continuar')
    await screen.findByRole('heading', { name: 'Conferir e enviar' })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
    expect(pedidos.some((p) => p.metodo !== 'GET')).toBe(false)

    rede.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(introducaoNaApi(pedidos)).toBe('Escrita sem rede.'))
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ palavrasChave: ['adsorção', 'zeólita', 'PSA'] })
    await waitFor(() => expect(screen.queryByText(SALVO_AQUI)).not.toBeInTheDocument())
    expect(manuscritoGuardado(membro.id, ID)).toBeNull()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled()
  })

  it('rascunho guardado no aparelho abre na tela e vai para a API quando ela abre com conexão', async () => {
    guardarManuscrito(membro.id, ID, form('Guardada antes.'))
    const pedidos = api()
    emRota(`/r/RQ/submeter/${ID}`)
    expect(await screen.findByLabelText('Introdução')).toHaveValue('Guardada antes.')
    await waitFor(() => expect(introducaoNaApi(pedidos)).toBe('Guardada antes.'))
    expect(manuscritoGuardado(membro.id, ID)).toBeNull()
  })

  it('queda de rede ao salvar guarda no aparelho e deixa seguir para o próximo passo', async () => {
    api({
      [`PUT /api/manuscritos/${ID}/rascunho`]: () => {
        throw new TypeError('Failed to fetch')
      },
    })
    emRota(`/r/RQ/submeter/${ID}`)
    await screen.findByRole('heading', { name: 'Texto em seções' })
    preencher('Introdução', 'Quase perdida.')
    clicar('Continuar')
    expect(await screen.findByRole('heading', { name: 'Dados de publicação' })).toBeInTheDocument()
    expect(screen.getByText(SALVO_AQUI)).toBeInTheDocument()
    expect(manuscritoGuardado(membro.id, ID)?.secoes.find((s) => s.chave === 'introducao')?.texto).toBe('Quase perdida.')
  })

  it('queda de rede ao enviar guarda o rascunho, não submete e mostra a falha do fluxo', async () => {
    let caiu = false
    const pedidos = api({
      [`PUT /api/manuscritos/${ID}/rascunho`]: () => {
        if (caiu) throw new TypeError('Failed to fetch')
        return { corpo: emRascunho }
      },
    })
    emRota(`/r/RQ/submeter/${ID}`)
    await screen.findByRole('heading', { name: 'Texto em seções' })
    clicar('Continuar')
    await screen.findByRole('heading', { name: 'Dados de publicação' })
    clicar('Continuar')
    await screen.findByRole('heading', { name: 'Conferir e enviar' })
    fireEvent.click(screen.getByRole('checkbox'))
    caiu = true
    clicar('Enviar')
    expect(await screen.findByText('Não conseguimos enviar. Seu rascunho está guardado; tente de novo.')).toBeInTheDocument()
    expect(manuscritoGuardado(membro.id, ID)).not.toBeNull()
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false)
  })

  it('recusa da API ao mandar o guardado mostra o motivo e mantém o rascunho no aparelho', async () => {
    guardarManuscrito(membro.id, ID, form('Guardada antes.'))
    api({ [`PUT /api/manuscritos/${ID}/rascunho`]: { status: 400, corpo: erro('entrada_invalida', 'Confira.', [{ campo: 'titulo', mensagem: 'Título fictício recusado.' }]) } })
    emRota(`/r/RQ/submeter/${ID}`)
    expect(await screen.findByText('Título fictício recusado.')).toBeInTheDocument()
    expect(manuscritoGuardado(membro.id, ID)).not.toBeNull()
  })

  it('o rascunho de outra pessoa no mesmo aparelho não aparece nem vai para a API', async () => {
    guardarManuscrito(OUTRA, ID, form('Texto de outra pessoa.'))
    const pedidos = api()
    emRota(`/r/RQ/submeter/${ID}`)
    expect(await screen.findByLabelText('Introdução')).toHaveValue('')
    expect(screen.queryByText(SALVO_AQUI)).not.toBeInTheDocument()
    expect(pedidos.some((p) => p.metodo === 'PUT')).toBe(false)
    esquecerManuscrito(OUTRA, ID)
  })

  it('manuscrito já enviado por outro aparelho apaga o que ficou guardado aqui', async () => {
    guardarManuscrito(membro.id, ID, form('Já não serve.'))
    api({ [`GET /api/manuscritos/${ID}`]: { corpo: { ...emRascunho, etapa: 'submetido', rascunho: null } } })
    emRota(`/r/RQ/submeter/${ID}`)
    expect(await screen.findByRole('link', { name: 'Abrir o manuscrito' })).toBeInTheDocument()
    await waitFor(() => expect(manuscritoGuardado(membro.id, ID)).toBeNull())
  })

  it('rascunho guardado inválido é ignorado', () => {
    window.localStorage.setItem(`poc:manuscrito:${membro.id}:${ID}`, '{quebrado')
    expect(manuscritoGuardado(membro.id, ID)).toBeNull()
    window.localStorage.setItem(`poc:manuscrito:${membro.id}:${ID}`, JSON.stringify({ titulo: 3 }))
    expect(manuscritoGuardado(membro.id, ID)).toBeNull()
  })

  it('sem sessão, o rascunho guardado sai do navegador (AM-014)', () => {
    guardarManuscrito(membro.id, ID, form('Some ao sair.'))
    esquecerDadosDoAparelho()
    expect(manuscritoGuardado(membro.id, ID)).toBeNull()
  })
})
