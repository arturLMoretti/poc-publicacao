// Formato único de erro, CSRF e tipo do corpo (CLAUDE.md; AM-018; fluxos, convenções).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import { ErroApi } from '../src/erros.ts'
import { LIMITE_CORPO, LIMITE_GERAL } from '../src/servidor.ts'
import { bancoDeTeste, ORIGEM, servidorDeTeste } from './ajudantes.ts'

const banco = bancoDeTeste()
let app: FastifyInstance

beforeAll(async () => {
  const servidor = await servidorDeTeste(banco)
  // Rotas só deste teste, para exercitar o tratamento de erro sem depender de requisitos ainda não implementados.
  servidor.post('/api/teste/eco', {
    schema: { body: z.object({ titulo: z.string().min(3), autores: z.array(z.object({ nome: z.string().min(1) })) }) },
  }, async (pedido) => pedido.body)
  servidor.get('/api/teste/recusa', async () => {
    throw new ErroApi('nao_autenticado')
  })
  servidor.get('/api/teste/quebra', async () => {
    throw new Error('detalhe interno do banco com email@exemplo.org')
  })
  app = servidor
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await banco.destroy()
})

const json = { 'content-type': 'application/json', origin: ORIGEM }

describe('erros no formato único', () => {
  it('entrada inválida devolve a lista do que corrigir, campo a campo', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: json, payload: { titulo: 'a', autores: [{ nome: '' }] } })
    expect(r.statusCode).toBe(400)
    const corpo = r.json()
    expect(corpo.codigo).toBe('entrada_invalida')
    expect(corpo.mensagem).toBe('Confira os campos indicados.')
    expect(corpo.campos.map((c: { campo: string }) => c.campo).sort()).toEqual(['autores.0.nome', 'titulo'])
  })

  it('entrada válida passa', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: json, payload: { titulo: 'Título', autores: [] } })
    expect(r.statusCode).toBe(200)
  })

  it('JSON quebrado é entrada inválida', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: json, payload: '{"titulo":' })
    expect(r.statusCode).toBe(400)
    expect(r.json().codigo).toBe('entrada_invalida')
  })

  it('erro da regra de negócio sai com o código e a mensagem do fluxo', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/teste/recusa' })
    expect(r.statusCode).toBe(401)
    expect(r.json()).toEqual({ codigo: 'nao_autenticado', mensagem: 'Entre para continuar.' })
  })

  it('erro inesperado não vaza o detalhe', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/teste/quebra' })
    expect(r.statusCode).toBe(500)
    expect(r.json()).toEqual({ codigo: 'erro_interno', mensagem: 'Algo deu errado. Tente de novo em instantes.' })
  })

  it('rota inexistente responde igual a sem acesso', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/nao-existe' })
    expect(r.statusCode).toBe(404)
    expect(r.json()).toEqual({ codigo: 'sem_acesso', mensagem: 'Você não tem acesso a esta página.' })
  })
})

describe('proteção contra CSRF (AM-018)', () => {
  it('Origin estranho recebe 403', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: { ...json, origin: 'https://outro.site' }, payload: { titulo: 'Título', autores: [] } })
    expect(r.statusCode).toBe(403)
    expect(r.json().codigo).toBe('origem_recusada')
  })

  it('pedido que grava sem Origin recebe 403', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: { 'content-type': 'application/json' }, payload: { titulo: 'Título', autores: [] } })
    expect(r.statusCode).toBe(403)
  })

  it('leitura não precisa de Origin', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/saude' })
    expect(r.statusCode).toBe(200)
  })

  it.each([
    ['text/plain', '{"titulo":"Título","autores":[]}'],
    ['application/x-www-form-urlencoded', 'titulo=T%C3%ADtulo'],
    ['multipart/form-data; boundary=x', '--x--'],
  ])('corpo %s recebe 415', async (tipo, corpo) => {
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: { origin: ORIGEM, 'content-type': tipo }, payload: corpo })
    expect(r.statusCode).toBe(415)
    expect(r.json().codigo).toBe('tipo_nao_aceito')
  })
})

describe('corpo e quantidade de pedidos (AM-028)', () => {
  it('corpo acima de 2 MB recebe 413', async () => {
    const payload = JSON.stringify({ titulo: 'x'.repeat(2 * 1024 * 1024), autores: [] })
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: json, payload })
    expect(r.statusCode).toBe(413)
    expect(r.json()).toEqual({ codigo: 'grande_demais', mensagem: 'O conteúdo enviado é grande demais.' })
  })

  it('corpo entre 1 MB e 2 MB passa do limite padrão do Fastify', async () => {
    const titulo = 'x'.repeat(1.5 * 1024 * 1024)
    const r = await app.inject({ method: 'POST', url: '/api/teste/eco', headers: json, payload: { titulo, autores: [] } })
    expect(r.statusCode).toBe(200)
  })

  it('o padrão da API é 100 pedidos por minuto e 2 MB de corpo', () => {
    expect(LIMITE_GERAL).toEqual({ max: 100, timeWindow: 60_000 })
    expect(LIMITE_CORPO).toBe(2 * 1024 * 1024)
  })

  it('passar do limite geral devolve 429 só para aquele endereço', async () => {
    const limitado = await servidorDeTeste(banco, undefined, { max: 3, timeWindow: 60_000 })
    try {
      const saude = (remoteAddress: string) => limitado.inject({ method: 'GET', url: '/api/saude', remoteAddress })
      for (let i = 0; i < 3; i += 1) expect((await saude('203.0.113.1')).statusCode).toBe(200)
      const barrado = await saude('203.0.113.1')
      expect(barrado.statusCode).toBe(429)
      expect(barrado.json()).toEqual({ codigo: 'muitas_tentativas', mensagem: 'Muitas tentativas. Espere alguns minutos e tente de novo.' })
      expect((await saude('203.0.113.2')).statusCode).toBe(200)
    } finally {
      await limitado.close()
    }
  })
})

describe('esquemas de entrada estritos (AM-012)', () => {
  it('campo desconhecido no corpo recebe 400 com o nome do campo', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/sessao', headers: json, payload: { email: 'pessoa@exemplo.test', senha: 'x', papel: 'admin' } })
    expect(r.statusCode).toBe(400)
    expect(r.json()).toMatchObject({ codigo: 'entrada_invalida', campos: [{ campo: 'corpo', mensagem: 'Campo não aceito: papel.' }] })
  })

  // Toda rota com corpo, inclusive as que vierem depois: o OpenAPI gerado dos esquemas zod precisa dizer que só os
  // campos conhecidos entram, em cada objeto do corpo.
  it('todo corpo de pedido da API recusa campo desconhecido', async () => {
    const documento = app.swagger() as { paths: Record<string, Record<string, { requestBody?: { content: Record<string, { schema: unknown }> } }>> }
    const frouxos: string[] = []
    for (const [caminho, metodos] of Object.entries(documento.paths)) {
      if (caminho.startsWith('/api/teste/')) continue
      for (const [metodo, operacao] of Object.entries(metodos)) {
        const esquema = operacao.requestBody?.content['application/json']?.schema
        if (esquema) frouxos.push(...objetosAbertos(esquema).map((onde) => `${metodo.toUpperCase()} ${caminho} ${onde}`))
      }
    }
    expect(frouxos).toEqual([])
  })
})

// Caminhos, dentro de um JSON Schema, dos objetos que aceitam propriedade a mais.
function objetosAbertos(esquema: unknown, onde = '#'): string[] {
  if (Array.isArray(esquema)) return esquema.flatMap((item, i) => objetosAbertos(item, `${onde}/${i}`))
  if (typeof esquema !== 'object' || esquema === null) return []
  const no = esquema as Record<string, unknown>
  const aqui = no.type === 'object' && no.additionalProperties !== false ? [onde] : []
  return [...aqui, ...Object.entries(no).flatMap(([chave, valor]) => objetosAbertos(valor, `${onde}/${chave}`))]
}
