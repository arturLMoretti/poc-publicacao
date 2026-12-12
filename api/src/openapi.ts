// Gera docs/api/openapi.yaml a partir dos esquemas zod das rotas (CLAUDE.md: rota nova ou mudada atualiza o arquivo no mesmo PR).
// Não conecta no banco: o pool do Kysely só abre conexão na primeira consulta.
import { writeFile } from 'node:fs/promises'
import { criarBanco } from './banco.ts'
import { criarServidor } from './servidor.ts'

const banco = criarBanco('postgres://sem-conexao@localhost/nenhum')
const app = await criarServidor({ config: { ORIGEM_APP: 'https://localhost', NIVEL_LOG: 'silent', SEGREDO_AUTH: 'so-para-gerar-o-openapi-sem-uso-real' }, banco })
await app.ready()
const destino = new URL('../../docs/api/openapi.yaml', import.meta.url)
// eslint-disable-next-line security/detect-non-literal-fs-filename -- destino é fixo, montado acima a partir deste arquivo
await writeFile(destino, app.swagger({ yaml: true }))
await app.close()
await banco.destroy()
console.log('docs/api/openapi.yaml atualizado')
