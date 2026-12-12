// Roda as migrações com o Kysely. Conecta como req_dono pela variável DATABASE_URL.
//   npm run migrar            -> sobe até a última
//   npm run migrar:desfazer   -> desfaz a última
//   npm run migrar:zerar      -> desfaz todas (só em homologação ou teste)
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Kysely, PostgresDialect } from 'kysely'
import { FileMigrationProvider, Migrator, NO_MIGRATIONS } from 'kysely/migration'
import pg from 'pg'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('Defina DATABASE_URL (usuário req_dono).')
  process.exit(1)
}

const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url }) }) })
const migrator = new Migrator({
  db,
  provider: new FileMigrationProvider({
    fs,
    path,
    migrationFolder: path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations'),
  }),
})

const comando = process.argv[2] ?? 'subir'
const { error, results } =
  comando === 'desfazer' ? await migrator.migrateDown()
  : comando === 'zerar' ? await migrator.migrateTo(NO_MIGRATIONS)
  : await migrator.migrateToLatest()

for (const r of results ?? []) {
  const sentido = r.direction === 'Up' ? 'subiu' : 'desceu'
  const estado = r.status === 'Success' ? 'ok' : r.status === 'Error' ? 'FALHOU' : 'não rodou'
  console.log(`${estado} · ${r.migrationName} ${sentido}`)
}
await db.destroy()
if (error) {
  console.error(error instanceof Error ? error.message : error)
  console.error('Nada foi aplicado: as migrações rodam numa transação só.')
  process.exit(1)
}
