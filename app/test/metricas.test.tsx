// Métricas sem cookie (ADR-008, PRD seção 2): painel da revista com as metas e a pergunta de transparência ao autor.
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PainelMetricas } from '@poc/compartilhado/metricas.ts'
import { metasDo } from '@/metricas/Metricas'
import { admin, clicar, emRota, erro, logado, membro, revistaRq, simularApi } from './api-falsa'

const ID = '00000000-0000-4000-8000-0000000000c1'
const dia = '2026-12-13T15:00:00.000Z'
const revista = { sigla: 'RQ', nome: revistaRq.nome }
const editora = { ...membro, segundoFatorAtivo: true, precisaSegundoFator: true }

const vazio: PainelMetricas = {
  desde: '2026-09-15',
  ate: '2026-12-13',
  submetidos: 0,
  publicacoes: { emitidas: 0, comResumoSimples: 0, compartilhadas: 0 },
  aberturas: { direto: 0, buscador: 0, rede_social: 0, outro: 0 },
  citacoes: { copiadas: 0, baixadas: 0 },
  transparencia: { sim: 0, nao: 0 },
  cartas: { enviadas: 0, comPontoSemResposta: 0, comPontoLigado: 0 },
  pareceres: { noPrazo: 0, atrasados: 0 },
  convites: { aceitos: 0, recusados: 0 },
  retiradas: { pedidas: 0, aceitas: 0, recusadas: 0 },
}

const cheio: PainelMetricas = {
  ...vazio,
  submetidos: 5,
  publicacoes: { emitidas: 4, comResumoSimples: 4, compartilhadas: 1 },
  aberturas: { direto: 12, buscador: 3, rede_social: 2, outro: 1 },
  citacoes: { copiadas: 6, baixadas: 2 },
  transparencia: { sim: 9, nao: 1 },
  cartas: { enviadas: 2, comPontoSemResposta: 1, comPontoLigado: 2 },
  pareceres: { noPrazo: 1, atrasados: 2 },
  convites: { aceitos: 3, recusados: 1 },
  retiradas: { pedidas: 1, aceitas: 0, recusadas: 1 },
}

const manuscrito = (etapa: string, perguntarTransparencia: boolean) => ({
  id: ID, titulo: 'Adsorção fictícia em zeólita', revista, etapa, etapaDesde: dia, prazoEm: null, versaoAtual: 1, atualizadoEm: dia,
  meuPapel: 'autor', rascunho: null, cienciaDadosPublicosEm: dia, versoes: [{ numero: 1, criadaEm: dia }], eventos: [], registro: etapa === 'publicado' ? '2026.00042' : null, perguntarTransparencia,
})

afterEach(() => vi.unstubAllGlobals())

describe('painel de métricas da revista', () => {
  it('mostra o período, as metas com a situação em texto e as contagens de uso', async () => {
    simularApi({ 'GET /api/eu': logado(editora), 'GET /api/revistas/RQ/metricas': { corpo: cheio } })
    emRota('/r/RQ/metricas')
    expect(await screen.findByRole('heading', { name: 'Métricas · RQ' })).toBeInTheDocument()
    expect(screen.getByText(/De 15\/09\/2026 a 13\/12\/2026/)).toBeInTheDocument()
    expect(screen.getByText('90%')).toBeInTheDocument()
    expect(screen.getByText('1 de 2')).toBeInTheDocument()
    expect(screen.getAllByText('Meta: pelo menos 80%. Meta atingida.')).toHaveLength(2)
    expect(screen.getByText('Meta: nenhuma. Abaixo da meta.')).toBeInTheDocument()
    expect(screen.getByText('Aberturas vindas de buscadores').nextSibling).toHaveTextContent('3')
    expect(screen.getByRole('link', { name: 'Página da revista' })).toHaveAttribute('href', '/r/RQ')
  })

  it('sem dados, as metas em percentual dizem "Sem dados ainda"', async () => {
    simularApi({ 'GET /api/eu': logado(editora), 'GET /api/revistas/RQ/metricas': { corpo: vazio } })
    emRota('/r/RQ/metricas')
    expect(await screen.findAllByText('Meta: pelo menos 80%. Sem dados ainda.')).toHaveLength(2)
    expect(screen.getAllByText('sem dados ainda').length).toBeGreaterThan(0)
    expect(screen.getByText('Meta: pelo menos 3 em 90 dias. Abaixo da meta.')).toBeInTheDocument()
  })

  it('quem não pode ver recebe sem acesso', async () => {
    simularApi({ 'GET /api/eu': logado(membro) })
    emRota('/r/RQ/metricas')
    expect(await screen.findByRole('alert')).toHaveTextContent('Você não tem acesso a esta página.')
  })

  it('metas seguem os números do PRD', () => {
    const metas = metasDo(cheio)
    expect(metas.map((m) => m.atingida)).toEqual([true, true, false, false, true, true, false])
    expect(metasDo(vazio).map((m) => m.atingida)).toEqual([false, null, null, null, null, null, null])
  })

  it('a página da revista leva o editor e o admin às métricas, e não o membro', async () => {
    simularApi({ 'GET /api/eu': logado(admin), 'GET /api/revistas/RQ': { corpo: revistaRq }, 'GET /api/revistas/RQ/membros': { corpo: [] } })
    const { unmount } = emRota('/r/RQ')
    expect(await screen.findByRole('link', { name: 'Métricas de uso' })).toHaveAttribute('href', '/r/RQ/metricas')
    expect(screen.queryByRole('link', { name: 'Painel dos manuscritos' })).not.toBeInTheDocument()
    unmount()
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/revistas/RQ': { corpo: revistaRq } })
    emRota('/r/RQ')
    await screen.findByRole('heading', { name: revistaRq.nome })
    expect(screen.queryByRole('link', { name: 'Métricas de uso' })).not.toBeInTheDocument()
  })

  it('o painel dos manuscritos leva às métricas', async () => {
    simularApi({ 'GET /api/eu': logado(editora), 'GET /api/revistas/RQ/painel': { corpo: { revista: { ...revista, prazos: revistaRq.prazos }, manuscritos: [] } } })
    emRota('/r/RQ/painel')
    expect(await screen.findByRole('link', { name: 'Métricas' })).toHaveAttribute('href', '/r/RQ/metricas')
  })
})

describe('pergunta de transparência ao autor', () => {
  it('aparece quando o manuscrito chega ao fim, envia a resposta e agradece', async () => {
    const pedidos = simularApi({
      'GET /api/eu': logado(membro),
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('recusado', true) },
      [`POST /api/manuscritos/${ID}/transparencia`]: { status: 204 },
    })
    emRota(`/m/${ID}`)
    expect(await screen.findByRole('heading', { name: 'Você soube em que pé estava o artigo durante o processo?' })).toBeInTheDocument()
    clicar('Não')
    expect(await screen.findByRole('status')).toHaveTextContent('Obrigado pela resposta.')
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ resposta: 'nao' })
  })

  it('não aparece quando a API diz que não é para perguntar', async () => {
    simularApi({ 'GET /api/eu': logado(membro), [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('publicado', false) } })
    emRota(`/m/${ID}`)
    await screen.findByText(/Registro REQ\/2026\.00042/)
    expect(screen.queryByRole('button', { name: 'Sim' })).not.toBeInTheDocument()
  })

  it('erro ao responder mostra a mensagem e mantém a pergunta', async () => {
    simularApi({
      'GET /api/eu': logado(membro),
      [`GET /api/manuscritos/${ID}`]: { corpo: manuscrito('publicado', true) },
      [`POST /api/manuscritos/${ID}/transparencia`]: { status: 409, corpo: erro('conflito', 'Você já respondeu esta pergunta.') },
    })
    emRota(`/m/${ID}`)
    await screen.findByRole('button', { name: 'Sim' })
    clicar('Sim')
    expect(await screen.findByRole('alert')).toHaveTextContent('Você já respondeu esta pergunta.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sim' })).toBeInTheDocument())
  })
})
