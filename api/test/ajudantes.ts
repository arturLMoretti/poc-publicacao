// Ajudantes dos testes da API: servidor com banco de teste, logs capturados, contas fictícias e código do app autenticador.
import { createHmac, randomInt, randomUUID } from 'node:crypto'
import { Writable } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import { inject } from 'vitest'
import { gerarHashSenha } from '../src/autenticacao/senha.ts'
import { criarBanco, type Banco } from '../src/banco.ts'
import { criarServidor } from '../src/servidor.ts'

export const ORIGEM = 'https://app.teste'
export const SENHA = 'uma senha de teste bem longa'
// Nos testes, toda senha com a palavra "vazada" conta como vazada; o Have I Been Pwned não é chamado.
export const SENHA_VAZADA = 'esta senha esta vazada 123'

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

// Todo teste fala do mesmo endereço; o limite geral de 100 por minuto (AM-028) tem teste próprio em servidor.test.ts,
// com um limite menor. Nos outros, o teto é alto para um arquivo com muitos pedidos não receber 429.
const LIMITE_GERAL_DOS_TESTES = { max: 100_000, timeWindow: 60_000 }

export async function servidorDeTeste(banco: Banco, destinoLog?: Writable, limiteGeral = LIMITE_GERAL_DOS_TESTES) {
  return criarServidor({
    config: { ORIGEM_APP: ORIGEM, NIVEL_LOG: destinoLog ? 'info' : 'silent', SEGREDO_AUTH: 'chave-so-de-teste-'.repeat(3) },
    banco,
    destinoLog,
    senhaVazada: async (senha) => senha.includes('vazada'),
    limiteGeral,
  })
}

export const comOrigem = { origin: ORIGEM }

// E-mail único por teste: os arquivos de teste dividem o mesmo banco e rodam em paralelo.
export function emailNovo(prefixo = 'pessoa'): string {
  return `${prefixo}-${randomUUID()}@exemplo.test`
}

export async function criarPessoa(banco: Banco, { papel = 'membro', email = emailNovo() }: { papel?: 'membro' | 'admin'; email?: string } = {}) {
  const usuario = await banco.insertInto('usuarios').values({ nome: 'Pessoa Fictícia', email, papel }).returning('id').executeTakeFirstOrThrow()
  await banco.insertInto('contas').values({ usuario_id: usuario.id, conta_id: usuario.id, provedor: 'credential', senha_hash: await gerarHashSenha(SENHA) }).execute()
  return { id: usuario.id, email }
}

// Junta os Set-Cookie de uma resposta num cabeçalho Cookie, como o navegador faria (cookie apagado sai da lista).
export function cookiesDe(setCookie: string | string[] | undefined, anteriores = ''): string {
  const mapa = new Map(anteriores.split('; ').filter(Boolean).map((par) => par.split('=') as [string, string]))
  for (const linha of [setCookie ?? []].flat()) {
    const [par = '', ...atributos] = linha.split('; ')
    const [nome = '', valor = ''] = par.split('=')
    if (atributos.includes('Max-Age=0') || valor === '') mapa.delete(nome)
    else mapa.set(nome, valor)
  }
  return [...mapa].map(([nome, valor]) => `${nome}=${valor}`).join('; ')
}

export async function entrar(app: FastifyInstance, email: string, senha = SENHA) {
  const r = await app.inject({ method: 'POST', url: '/api/sessao', headers: comOrigem, payload: { email, senha } })
  return { resposta: r, cookie: cookiesDe(r.headers['set-cookie']) }
}

// Código TOTP (RFC 6238, SHA-1, 30 s, 6 dígitos) a partir do endereço otpauth:// que a API devolve.
export function codigoTotp(uri: string, deslocamento = 0): string {
  const segredo = decodificarBase32(new URL(uri).searchParams.get('secret') ?? '')
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + deslocamento))
  const hmac = createHmac('sha1', segredo).update(contador).digest()
  const inicio = (hmac.at(-1) ?? 0) & 0xf
  return String((hmac.readUInt32BE(inicio) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

function decodificarBase32(texto: string): Buffer {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...texto.replace(/=+$/, '')].map((c) => alfabeto.indexOf(c).toString(2).padStart(5, '0')).join('')
  const bytes: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(bytes)
}

// Liga o segundo fator de uma pessoa já logada e devolve o endereço do app autenticador e os códigos de recuperação.
export async function ligarSegundoFator(app: FastifyInstance, cookie: string, senha = SENHA) {
  const r = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator', headers: { ...comOrigem, cookie }, payload: { senha } })
  const { uri, codigosRecuperacao } = r.json() as { uri: string; codigosRecuperacao: string[] }
  const c = await app.inject({ method: 'POST', url: '/api/eu/segundo-fator/confirmar', headers: { ...comOrigem, cookie }, payload: { codigo: codigoTotp(uri) } })
  return { uri, codigosRecuperacao, cookie: cookiesDe(c.headers['set-cookie'], cookie) }
}

// Admin pronto para usar: conta, login e segundo fator ligado (AM-005).
export async function adminLogado(app: FastifyInstance, banco: Banco) {
  const { id, email } = await criarPessoa(banco, { papel: 'admin' })
  const { cookie } = await entrar(app, email)
  const ligado = await ligarSegundoFator(app, cookie)
  return { id, email, cookie: ligado.cookie, uri: ligado.uri }
}

// Conexão como dono do banco, só para os testes lerem o que req_api não lê (auditoria).
export function bancoDono(): Banco {
  return criarBanco(inject('urlDono'))
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
// Sigla única por teste: os arquivos dividem o mesmo banco.
export const siglaNova = () => `T${Array.from({ length: 7 }, () => LETRAS[randomInt(LETRAS.length)]).join('')}`

// Membro com conta, login e, por padrão, segundo fator ligado.
export async function pessoaLogada(app: FastifyInstance, banco: Banco, segundoFator = true) {
  const pessoa = await criarPessoa(banco)
  const { cookie } = await entrar(app, pessoa.email)
  return { ...pessoa, cookie: segundoFator ? (await ligarSegundoFator(app, cookie)).cookie : cookie }
}

export type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

// Pedido com cookie e Origin, como o app faz.
export function pedidoDe(app: FastifyInstance) {
  return (cookie: string, method: Metodo, url: string, payload?: object) =>
    app.inject({ method, url, headers: { ...comOrigem, cookie }, ...(payload ? { payload } : {}) })
}

export const dadosRevista = (nome = 'Revista Fictícia de Testes') =>
  ({ nome, descricao: '', area: 'Química', licencaPadrao: 'CC-BY-4.0', prazos: { triagem: 7, aceite: 5, parecer: 21, respostaAutor: 30 } })

// Revista criada pelo admin pela rota, com os editores dados.
export async function revistaDeTeste(app: FastifyInstance, adminCookie: string, editores: string[], sigla = siglaNova()) {
  const r = await pedidoDe(app)(adminCookie, 'POST', '/api/revistas', { ...dadosRevista(), sigla: sigla.toLowerCase(), editores })
  if (r.statusCode !== 201) throw new Error(`revista não criada: ${r.statusCode}`)
  return r.json() as { id: string; sigla: string; nome: string }
}
