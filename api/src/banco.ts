// Conexão com o banco como req_api e a transação que registra quem age (CLAUDE.md, seção Banco; AM-016).
import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely'
import pg from 'pg'
import type { DB } from '@poc/compartilhado/banco.ts'

export type Banco = Kysely<DB>
export type Transacao = Transaction<DB>

export function criarBanco(url: string): Banco {
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url, max: 10 }) }) })
}

// Toda transação da API começa marcando o ator, com o id como parâmetro (nunca SET LOCAL montado com texto).
// O valor vale só dentro da transação: os gatilhos de auditoria e updated_by leem req.ator.
export function emTransacao<T>(banco: Banco, ator: string | null, trabalho: (trx: Transacao) => Promise<T>): Promise<T> {
  return banco.transaction().execute(async (trx) => {
    await sql`SELECT set_config('req.ator', ${ator ?? ''}, true)`.execute(trx)
    return trabalho(trx)
  })
}
