// Contadores de uso (ADR-008): cada evento soma 1 na linha do dia, da revista, do registro e do detalhe.
// Nada de pessoa entra aqui: sem id de quem agiu, sem IP, sem cookie, sem texto do manuscrito ou do parecer.
// O dia é o de Brasília, para o painel bater com o calendário de quem lê.
import { sql } from 'kysely'
import type { Origem, TipoMetrica } from '@poc/compartilhado/metricas.ts'
import type { Banco, Transacao } from '../banco.ts'

type Gravador = Banco | Transacao

export interface Evento {
  tipo: TipoMetrica
  revistaId?: string | null
  registroId?: string | null
  detalhe?: string | null
}

const diaEm = (agora: Date) => sql<string>`(${agora}::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date`

export async function contar(banco: Gravador, e: Evento, agora = new Date()) {
  await banco
    .insertInto('metricas_diarias')
    .values({ dia: diaEm(agora), revista_id: e.revistaId ?? null, registro_id: e.registroId ?? null, tipo: e.tipo, detalhe: e.detalhe ?? null, contagem: 1 })
    .onConflict((oc) => oc.constraint('metricas_diarias_unica').doUpdateSet({ contagem: (eb) => eb('metricas_diarias.contagem', '+', 1) }))
    .execute()
}

// Eventos da página pública, que chegam pelo código do registro (2026.00042), fora de uma transação da API.
// Registro que não existe não conta: o INSERT ... SELECT não acha linha e não grava nada.
export async function contarNoRegistro(banco: Gravador, sufixo: string, e: Omit<Evento, 'revistaId' | 'registroId'>, agora = new Date()) {
  await sql`
    INSERT INTO metricas_diarias (dia, revista_id, registro_id, tipo, detalhe, contagem)
    SELECT ${diaEm(agora)}, p.revista_id, r.id, ${e.tipo}, ${e.detalhe ?? null}, 1
    FROM registros r JOIN publicacoes p ON p.registro_id = r.id
    WHERE r.sufixo = ${sufixo}
    ON CONFLICT ON CONSTRAINT metricas_diarias_unica DO UPDATE SET contagem = metricas_diarias.contagem + 1
  `.execute(banco)
}

const BUSCADORES = ['google.', 'bing.com', 'duckduckgo.com', 'search.yahoo.com', 'yandex.', 'ecosia.org', 'search.brave.com', 'baidu.com']
const REDES = [
  'facebook.com',
  'fb.me',
  'instagram.com',
  'threads.net',
  'x.com',
  'twitter.com',
  't.co',
  'linkedin.com',
  'lnkd.in',
  'bsky.app',
  'reddit.com',
  'youtube.com',
  'tiktok.com',
  'whatsapp.com',
  'wa.me',
  't.me',
  'telegram.org',
  'mastodon.social',
  'researchgate.net',
]

const pertence = (host: string, dominio: string) => (dominio.endsWith('.') ? host.startsWith(dominio) || host.includes(`.${dominio}`) : host === dominio || host.endsWith(`.${dominio}`))

// Classifica o cabeçalho Referer. O endereço fica só na memória deste pedido.
export function origemDe(referer: string | undefined, origemApp: string): Origem {
  if (!referer) return 'direto'
  let host: string
  try {
    host = new URL(referer).hostname.toLowerCase()
  } catch {
    return 'direto'
  }
  if (host === new URL(origemApp).hostname) return 'direto'
  if (BUSCADORES.some((d) => pertence(host, d))) return 'buscador'
  if (REDES.some((d) => pertence(host, d))) return 'rede_social'
  return 'outro'
}

// Robôs de busca abrem a página o tempo todo; não são leitores. O nome do navegador é lido aqui e não é guardado.
export const ehRobo = (agenteDoNavegador: string | undefined) => !agenteDoNavegador || /bot|crawl|spider|slurp|preview/i.test(agenteDoNavegador)
