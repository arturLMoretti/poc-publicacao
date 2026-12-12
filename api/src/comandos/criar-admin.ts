// npm run criar-admin -- seu@email (na VM: docker compose exec api node src/comandos/criar-admin.ts seu@email).
// Imprime um link de convite de admin, de uso único e válido por 7 dias. Nenhuma senha passa pelo comando.
import { conviteDoPrimeiroAdmin } from '../autenticacao/primeiro-admin.ts'
import { criarBanco, emTransacao } from '../banco.ts'
import { lerConfig } from '../config.ts'

const config = lerConfig(process.env)
const banco = criarBanco(config.DATABASE_URL)
try {
  const { link, expiraEm } = await emTransacao(banco, null, (trx) => conviteDoPrimeiroAdmin(trx, process.argv[2] ?? '', config.ORIGEM_APP))
  process.stdout.write(`Convite de admin criado. Abra este link até ${expiraEm.toISOString()} e escolha a senha:\n${link}\n`)
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : 'Não deu para criar o convite.')
  process.exitCode = 1
} finally {
  await banco.destroy()
}
