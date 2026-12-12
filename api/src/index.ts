// Sobe a API. Em produção roda com `node src/index.ts` (Node 24 remove os tipos sozinho).
import { criarBanco } from './banco.ts'
import { lerConfig } from './config.ts'
import { criarServidor } from './servidor.ts'

const config = lerConfig(process.env)
const banco = criarBanco(config.DATABASE_URL)
const app = await criarServidor({ config, banco })

const encerrar = async () => {
  await app.close()
  await banco.destroy()
  process.exit(0)
}
process.on('SIGTERM', encerrar)
process.on('SIGINT', encerrar)

await app.listen({ host: '0.0.0.0', port: config.PORTA })
