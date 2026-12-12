// Revistas: aba da Gestão (só admin), lista para os membros e página da revista com revisores e autores (RF-034, FL-014).
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { admin, clicar, emRota, erro, logado, membro, preencher, simularApi } from './api-falsa'

const revistaRq = {
  id: '00000000-0000-4000-8000-0000000000a1',
  sigla: 'RQ',
  nome: 'Revista de Química Fictícia',
  descricao: 'Sobre a revista.',
  area: 'Química',
  licencaPadrao: 'CC-BY-4.0',
  prazos: { triagem: 7, aceite: 5, parecer: 21, respostaAutor: 30 },
  situacao: 'ativa',
  encerradaEm: null,
  editores: [{ id: membro.id, nome: membro.nome }],
  publicacoes: 0,
  manuscritosEmAndamento: 0,
  souEditor: false,
}
const pessoaAna = { id: membro.id, nome: membro.nome, email: membro.email, papel: 'membro', segundoFatorAtivo: true, criadaEm: '2026-12-01T12:00:00.000Z' }
const pessoaBia = { ...pessoaAna, id: admin.id, nome: admin.nome, email: admin.email, papel: 'admin' }
const revisorCarlos = { usuarioId: '00000000-0000-4000-8000-0000000000c2', nome: 'Carlos Revisor', email: 'carlos@exemplo.test', papel: 'revisor', adicionadoEm: '2026-12-12T12:00:00.000Z' }

async function abrirAbaRevistas(rotas: Parameters<typeof simularApi>[0]) {
  const pedidos = simularApi({ 'GET /api/eu': logado(admin), 'GET /api/convites': { corpo: [] }, 'GET /api/pessoas': { corpo: [pessoaAna, pessoaBia] }, ...rotas })
  emRota('/gestao')
  fireEvent.click(await screen.findByRole('tab', { name: 'Revistas' }))
  return pedidos
}

describe('gestão: revistas', () => {
  it('mostra o estado vazio e cria a primeira revista com os prazos padrão', async () => {
    let revistas: unknown[] = []
    const pedidos = await abrirAbaRevistas({
      'GET /api/revistas': () => ({ corpo: revistas }),
      'POST /api/revistas': () => ((revistas = [revistaRq]), { status: 201, corpo: revistaRq }),
    })
    expect(await screen.findByText('Nenhuma revista criada. Crie a primeira para receber submissões.')).toBeInTheDocument()
    clicar('Nova revista')
    preencher('Nome', 'Revista de Química Fictícia')
    preencher('Sigla', 'rq')
    fireEvent.click(screen.getByLabelText('Ana Pesquisadora'))
    clicar('Criar revista')
    expect(await screen.findByText('Revista salva.')).toBeInTheDocument()
    expect(await screen.findByText(/Revista de Química Fictícia · RQ/)).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({
      nome: 'Revista de Química Fictícia', descricao: '', area: '', licencaPadrao: 'CC-BY-4.0',
      prazos: { triagem: 7, aceite: 5, parecer: 21, respostaAutor: 30 }, sigla: 'rq', editores: [membro.id],
    })
  })

  it('mostra o motivo quando a sigla já existe', async () => {
    await abrirAbaRevistas({
      'GET /api/revistas': { corpo: [] },
      'POST /api/revistas': { status: 400, corpo: erro('entrada_invalida', 'Confira os campos.', [{ campo: 'sigla', mensagem: 'Já existe uma revista com a sigla RQ.' }]) },
    })
    await screen.findByRole('button', { name: 'Nova revista' })
    clicar('Nova revista')
    preencher('Nome', 'Outra')
    preencher('Sigla', 'RQ')
    clicar('Criar revista')
    expect(await screen.findByRole('alert')).toHaveTextContent('Já existe uma revista com a sigla RQ.')
    clicar('Voltar')
    expect(screen.queryByLabelText('Sigla')).not.toBeInTheDocument()
  })

  it('muda os dados sem mudar a sigla', async () => {
    const pedidos = await abrirAbaRevistas({ 'GET /api/revistas': { corpo: [revistaRq] }, 'PATCH /api/revistas/RQ': { corpo: revistaRq } })
    await screen.findByRole('button', { name: 'Mudar dados de Revista de Química Fictícia' })
    clicar('Mudar dados de Revista de Química Fictícia')
    expect(screen.getByText('Sigla RQ. A sigla não muda depois de criada.')).toBeInTheDocument()
    preencher('Entrega do parecer (dias)', '30')
    fireEvent.change(screen.getByLabelText('Licença padrão'), { target: { value: 'CC0-1.0' } })
    clicar('Salvar')
    expect(await screen.findByText('Revista salva.')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'PATCH')?.corpo).toMatchObject({ nome: revistaRq.nome, descricao: 'Sobre a revista.', licencaPadrao: 'CC0-1.0', prazos: { parecer: 30 } })
  })

  it('pede quem assume os manuscritos do editor que sai', async () => {
    const recusa = erro('conflito', 'Não foi possível concluir. Veja o motivo.', [
      { campo: `substitutos.${membro.id}`, mensagem: 'Ana Pesquisadora cuida de 2 manuscritos em andamento. Indique quem assume antes de remover.' },
    ])
    const pedidos = await abrirAbaRevistas({
      'GET /api/revistas': { corpo: [revistaRq] },
      'PUT /api/revistas/RQ/editores': (corpo) => ((corpo as { substitutos: unknown[] }).substitutos.length === 0 ? { status: 409, corpo: recusa } : { corpo: revistaRq }),
    })
    await screen.findByRole('button', { name: 'Mudar editores de Revista de Química Fictícia' })
    clicar('Mudar editores de Revista de Química Fictícia')
    fireEvent.click(screen.getByLabelText('Ana Pesquisadora'))
    fireEvent.click(screen.getByLabelText('Bia Admin'))
    clicar('Salvar editores')
    expect(await screen.findByRole('alert')).toHaveTextContent('Indique quem assume antes de remover.')
    expect(screen.getByLabelText('Quem assume os manuscritos de Ana Pesquisadora')).toHaveValue(admin.id)
    clicar('Salvar editores')
    expect(await screen.findByText('Revista salva.')).toBeInTheDocument()
    expect(pedidos.filter((p) => p.metodo === 'PUT').at(-1)?.corpo).toEqual({ editores: [admin.id], substitutos: [{ sai: membro.id, assume: admin.id }] })
  })

  it('encerra depois de confirmar e volta sem encerrar', async () => {
    let revistas: unknown[] = [revistaRq]
    await abrirAbaRevistas({
      'GET /api/revistas': () => ({ corpo: revistas }),
      'POST /api/revistas/RQ/encerrar': () => ((revistas = [{ ...revistaRq, situacao: 'encerrada', encerradaEm: '2026-12-12T12:00:00.000Z' }]), { corpo: revistas[0] }),
    })
    await screen.findByRole('button', { name: 'Encerrar Revista de Química Fictícia' })
    clicar('Encerrar Revista de Química Fictícia')
    expect(screen.getByText('Encerrar Revista de Química Fictícia? Novas submissões param; manuscritos em andamento seguem até a decisão.')).toBeInTheDocument()
    clicar('Voltar')
    clicar('Encerrar Revista de Química Fictícia')
    clicar('Sim, encerrar')
    expect(await screen.findByText('Revista encerrada.')).toBeInTheDocument()
    expect(await screen.findByText(/· encerrada/)).toBeInTheDocument()
  })

  it('mostra por que não pode apagar e apaga quando pode', async () => {
    const motivo = 'Esta revista tem 3 publicações e não pode ser apagada, porque os registros são permanentes. Você pode encerrá-la: ela deixa de receber submissões e as páginas continuam no ar.'
    let pode = false
    await abrirAbaRevistas({
      'GET /api/revistas': () => ({ corpo: pode ? [] : [revistaRq] }),
      'DELETE /api/revistas/RQ': () => (pode ? { status: 204 } : { status: 409, corpo: erro('conflito', 'Não foi possível concluir.', [{ campo: 'revista', mensagem: motivo }]) }),
    })
    await screen.findByRole('button', { name: 'Apagar Revista de Química Fictícia' })
    clicar('Apagar Revista de Química Fictícia')
    expect(screen.getByText('Apagar Revista de Química Fictícia? Esta ação não pode ser desfeita.')).toBeInTheDocument()
    clicar('Sim, apagar')
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo)
    pode = true
    clicar('Apagar Revista de Química Fictícia')
    clicar('Sim, apagar')
    expect(await screen.findByText('Revista apagada.')).toBeInTheDocument()
  })
})

describe('revistas para os membros', () => {
  it('lista as revistas com link para a página de cada uma', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/revistas': { corpo: [{ ...revistaRq, souEditor: true }] } })
    emRota('/revistas')
    const link = await screen.findByRole('link', { name: 'Revista de Química Fictícia' })
    expect(link).toHaveAttribute('href', '/r/RQ')
    expect(screen.getByText('RQ · Química · você é editor')).toBeInTheDocument()
  })

  it('mostra o estado vazio', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/revistas': { corpo: [] } })
    emRota('/revistas')
    expect(await screen.findByText('Ainda não há revistas.')).toBeInTheDocument()
  })

  it('página da revista mostra dados e prazos, sem a gestão de membros para quem não é editor', async () => {
    simularApi({ 'GET /api/eu': logado(membro), 'GET /api/revistas/RQ': { corpo: { ...revistaRq, situacao: 'encerrada', encerradaEm: '2026-12-12T12:00:00.000Z' } } })
    emRota('/r/RQ')
    expect(await screen.findByRole('heading', { name: 'Revista de Química Fictícia' })).toBeInTheDocument()
    expect(screen.getByText(/Revista encerrada em 12\/12\/2026, 09:00/)).toBeInTheDocument()
    expect(screen.getByText('21 dias')).toBeInTheDocument()
    expect(screen.getByText('CC BY 4.0')).toBeInTheDocument()
    expect(screen.queryByText('Revisores e autores convidados')).not.toBeInTheDocument()
  })

  it('revista que não existe ou não é visível mostra sem acesso', async () => {
    simularApi({ 'GET /api/eu': logado(membro) })
    emRota('/r/XX')
    expect(await screen.findByRole('alert')).toHaveTextContent('Você não tem acesso a esta página.')
  })
})

describe('editor cuida de revisores e autores convidados', () => {
  const editora = { ...membro, segundoFatorAtivo: true, precisaSegundoFator: true }

  it('adiciona um revisor e tira', async () => {
    let membros: unknown[] = []
    const pedidos = simularApi({
      'GET /api/eu': logado(editora),
      'GET /api/revistas/RQ': { corpo: { ...revistaRq, souEditor: true } },
      'GET /api/revistas/RQ/membros': () => ({ corpo: membros }),
      'POST /api/revistas/RQ/membros': () => ((membros = [revisorCarlos]), { status: 201, corpo: membros }),
      [`DELETE /api/revistas/RQ/membros/revisor/${revisorCarlos.usuarioId}`]: () => ((membros = []), { status: 204 }),
    })
    emRota('/r/RQ')
    expect(await screen.findByText('Nenhum revisor ou autor convidado ainda.')).toBeInTheDocument()
    preencher('E-mail do membro', 'carlos@exemplo.test')
    clicar('Adicionar')
    expect(await screen.findByText('Carlos Revisor · revisor')).toBeInTheDocument()
    expect(pedidos.find((p) => p.metodo === 'POST')?.corpo).toEqual({ email: 'carlos@exemplo.test', papel: 'revisor' })
    clicar('Tirar Carlos Revisor como revisor')
    expect(await screen.findByText('Nenhum revisor ou autor convidado ainda.')).toBeInTheDocument()
  })

  it('mostra o erro ao adicionar quem não é membro e ao tirar', async () => {
    simularApi({
      'GET /api/eu': logado(editora),
      'GET /api/revistas/RQ': { corpo: { ...revistaRq, souEditor: true } },
      'GET /api/revistas/RQ/membros': { corpo: [{ ...revisorCarlos, papel: 'autor' }] },
      'POST /api/revistas/RQ/membros': { status: 400, corpo: erro('entrada_invalida', 'Confira.', [{ campo: 'email', mensagem: 'Não há membro com este e-mail.' }]) },
    })
    emRota('/r/RQ')
    await screen.findByText('Carlos Revisor · autor convidado')
    preencher('E-mail do membro', 'ninguem@exemplo.test')
    fireEvent.change(screen.getByLabelText('Papel na revista'), { target: { value: 'autor' } })
    clicar('Adicionar')
    expect(await screen.findByText('Não há membro com este e-mail.')).toBeInTheDocument()
    clicar('Tirar Carlos Revisor como autor convidado')
    expect(await screen.findByText('Você não tem acesso a esta página.')).toBeInTheDocument()
  })
})
