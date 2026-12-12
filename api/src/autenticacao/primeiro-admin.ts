// Primeiro admin (decisão C do plano): sem ninguém para convidar, um comando na VM gera o convite de admin.
// Só funciona enquanto não existe admin; depois disso, admins novos são convidados pela Gestão do app.
import { email as esquemaEmail } from '@poc/compartilhado/contas.ts'
import type { Transacao } from '../banco.ts'
import { gravarConvite } from './contas.ts'

export async function conviteDoPrimeiroAdmin(trx: Transacao, emailDigitado: string, origemApp: string) {
  const conferido = esquemaEmail.safeParse(emailDigitado)
  if (!conferido.success) throw new Error('E-mail inválido. Uso: npm run criar-admin -- seu@email')
  const admin = await trx.selectFrom('usuarios').select('id').where('papel', '=', 'admin').executeTakeFirst()
  if (admin) throw new Error('Já existe um admin. Convide outros admins pela Gestão do app.')
  const { token, expiraEm } = await gravarConvite(trx, { email: conferido.data, papel: 'admin', criadoPor: null })
  return { link: new URL(`/convite/${token}`, origemApp).toString(), expiraEm }
}
