// Prepara um banco novo para cada execução dos testes da API (TRD §9): cria o banco, roda todas as migrações
// como req_dono e entrega aos testes a conexão como req_api, a mesma que a API usa.
// Precisa de TESTE_PG_URL: conexão de superusuário a um PostgreSQL 18 só de teste (contêiner local ou serviço da CI).
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Kysely, PostgresDialect, sql } from 'kysely'
import { FileMigrationProvider, Migrator } from 'kysely/migration'
import pg from 'pg'
import type { TestProject } from 'vitest/node'

// Senha fixa só do banco de teste descartável (o ALTER ROLE não aceita parâmetro, então ela também aparece escrita no SQL abaixo).
const SENHA_TESTE = 'senha-so-de-teste'

declare module 'vitest' {
  export interface ProvidedContext {
    urlApi: string
    urlDono: string
  }
}

function urlCom(base: string, usuario: string, banco: string) {
  const url = new URL(base)
  url.username = usuario
  url.password = SENHA_TESTE
  url.pathname = `/${banco}`
  return url.toString()
}

async function migrar(urlDono: string) {
  const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: urlDono }) }) })
  const pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../db/migrations')
  const { error } = await new Migrator({ db, provider: new FileMigrationProvider({ fs, path, migrationFolder: pasta }) }).migrateToLatest()
  await db.destroy()
  if (error) throw error
}

export default async function preparar(projeto: TestProject) {
  const base = process.env.TESTE_PG_URL
  if (!base) throw new Error('Defina TESTE_PG_URL (superusuário de um PostgreSQL 18 só de teste).')
  const nome = `req_teste_${Date.now()}_${process.pid}`
  const admin = new Kysely<unknown>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: base, max: 1 }) }) })
  await sql`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'req_dono') THEN CREATE ROLE req_dono LOGIN CREATEROLE; END IF;
  END $$`.execute(admin)
  await sql`ALTER ROLE req_dono PASSWORD 'senha-so-de-teste'`.execute(admin)
  await sql`CREATE DATABASE ${sql.id(nome)} OWNER req_dono`.execute(admin)

  const urlDono = urlCom(base, 'req_dono', nome)
  await migrar(urlDono)
  // req_api nasce sem login pela migração; só o banco de teste ganha uma senha conhecida.
  await sql`ALTER ROLE req_api LOGIN PASSWORD 'senha-so-de-teste'`.execute(admin)

  projeto.provide('urlApi', urlCom(base, 'req_api', nome))
  projeto.provide('urlDono', urlDono)

  return async () => {
    await sql`DROP DATABASE IF EXISTS ${sql.id(nome)} WITH (FORCE)`.execute(admin)
    await admin.destroy()
  }
}
