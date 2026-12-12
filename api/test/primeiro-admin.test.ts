// Comando do primeiro admin (decisão C). Cada caso roda numa transação desfeita no fim, porque os outros
// arquivos de teste criam admins no mesmo banco.
import { afterAll, describe, expect, it } from 'vitest'
import { conviteDoPrimeiroAdmin } from '../src/autenticacao/primeiro-admin.ts'
import { hashToken } from '../src/autenticacao/tokens.ts'
import { emTransacao, type Transacao } from '../src/banco.ts'
import { bancoDeTeste, emailNovo } from './ajudantes.ts'

const banco = bancoDeTeste()
const DESFAZER = new Error('desfazer')

afterAll(() => banco.destroy())

async function semAdmins(teste: (trx: Transacao) => Promise<void>) {
  const execucao = emTransacao(banco, null, async (trx) => {
    await trx.updateTable('usuarios').set({ papel: 'membro' }).where('papel', '=', 'admin').execute()
    await teste(trx)
    throw DESFAZER
  })
  await expect(execucao).rejects.toBe(DESFAZER)
}

describe('convite do primeiro admin', () => {
  it('gera um convite de admin de 7 dias, sem quem criou', () =>
    semAdmins(async (trx) => {
      const email = emailNovo('primeiro-admin')
      const { link, expiraEm } = await conviteDoPrimeiroAdmin(trx, email, 'https://app.teste')
      expect(link).toMatch(/^https:\/\/app\.teste\/convite\/[\w-]{43}$/)
      const token = link.split('/convite/')[1] ?? ''
      const convite = await trx.selectFrom('convites_entrada').selectAll().where('token_hash', '=', hashToken(token)).executeTakeFirstOrThrow()
      expect(convite).toMatchObject({ email, papel: 'admin', criado_por: null, usado_em: null })
      expect(expiraEm.getTime() - Date.now()).toBeGreaterThan(6.99 * 86_400_000)
    }))

  it('recusa quando já existe admin', () =>
    semAdmins(async (trx) => {
      await trx.insertInto('usuarios').values({ nome: 'Admin Fictício', email: emailNovo(), papel: 'admin' }).execute()
      await expect(conviteDoPrimeiroAdmin(trx, emailNovo(), 'https://app.teste')).rejects.toThrow('Já existe um admin')
    }))

  it('recusa e-mail inválido', () =>
    semAdmins(async (trx) => {
      await expect(conviteDoPrimeiroAdmin(trx, 'sem-arroba', 'https://app.teste')).rejects.toThrow('E-mail inválido')
    }))
})
