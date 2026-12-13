// Sobe a API. Em produção roda com `node src/index.ts` (Node 24 remove os tipos sozinho).
import { criarBanco } from './banco.ts'
import { lerConfig } from './config.ts'
import { resumoDoErro } from './erros.ts'
import { agendarRotina } from './rotina/agendador.ts'
import { rodarRotinaDiaria } from './rotina/diaria.ts'
import { criarServidor } from './servidor.ts'

const config = lerConfig(process.env)
const banco = criarBanco(config.DATABASE_URL)
const app = await criarServidor({ config, banco, pastaExportacoes: config.PASTA_EXPORTACOES })

// Só contagens no log, nunca quem recebeu o aviso (AM-022).
const pararRotina = agendarRotina(
  async () => app.log.info({ rotina: await rodarRotinaDiaria(banco, new Date(), config.PASTA_EXPORTACOES) }, 'rotina diária'),
  (erro) => app.log.error(resumoDoErro(erro), 'rotina diária falhou'),
)

const encerrar = async () => {
  pararRotina()
  await app.close()
  await banco.destroy()
  process.exit(0)
}
process.on('SIGTERM', encerrar)
process.on('SIGINT', encerrar)

await app.listen({ host: '0.0.0.0', port: config.PORTA })
