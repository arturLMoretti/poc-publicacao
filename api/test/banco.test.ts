// A transação marca o ator com parâmetro, só dentro dela (CLAUDE.md, seção Banco; AM-016).
import { afterAll, describe, expect, it } from 'vitest'
import { sql } from 'kysely'
import { emTransacao, type Banco, type Transacao } from '../src/banco.ts'
import { bancoDeTeste } from './ajudantes.ts'

const banco = bancoDeTeste()
afterAll(() => banco.destroy())

const atorAtual = async (exec: Banco | Transacao) =>
  (await sql<{ ator: string | null }>`SELECT current_setting('req.ator', true) AS ator`.execute(exec)).rows[0]?.ator

describe('emTransacao', () => {
  it('marca o ator dentro da transação', async () => {
    const id = '0192f0c6-0000-7000-8000-000000000001'
    expect(await emTransacao(banco, id, (trx) => atorAtual(trx))).toBe(id)
  })

  it('o ator não vaza para fora da transação', async () => {
    await emTransacao(banco, '0192f0c6-0000-7000-8000-000000000002', async () => undefined)
    const fora = await atorAtual(banco)
    expect(fora === null || fora === '').toBe(true)
  })

  it('texto com aspas vira valor, nunca comando (AM-016)', async () => {
    const malicioso = "x'; DROP TABLE eventos; --"
    expect(await emTransacao(banco, malicioso, (trx) => atorAtual(trx))).toBe(malicioso)
    const existe = await sql<{ existe: boolean }>`SELECT to_regclass('public.eventos') IS NOT NULL AS existe`.execute(banco)
    expect(existe.rows[0]?.existe).toBe(true)
  })

  it('sem ator, a marca fica vazia', async () => {
    expect(await emTransacao(banco, null, (trx) => atorAtual(trx))).toBe('')
  })

  it('erro desfaz a transação inteira', async () => {
    await expect(
      emTransacao(banco, null, async (trx) => {
        await sql`CREATE TEMP TABLE prova_desfazer (x int) ON COMMIT DROP`.execute(trx)
        throw new Error('falhou no meio')
      }),
    ).rejects.toThrow('falhou no meio')
  })
})
