// Confere a licença de todas as dependências de produção, das três pastas (api, app, compartilhado) e da raiz.
// O license-checker só lê as dependências do package.json da raiz, então os pacotes dos workspaces ficavam de fora.
// Lista permitida: CLAUDE.md, seção Stack. Expressões SPDX: com OR basta uma permitida; com AND, todas.
import { execFileSync } from 'node:child_process'

export const permitidas = new Set(['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'PostgreSQL'])

export function licencaPermitida(licenca) {
  if (typeof licenca !== 'string' || licenca.trim() === '') return false
  const expressao = licenca.replace(/[()]/g, ' ').trim()
  if (/\sOR\s/.test(expressao)) return expressao.split(/\s+OR\s+/).some(licencaPermitida)
  if (/\sAND\s/.test(expressao)) return expressao.split(/\s+AND\s+/).every(licencaPermitida)
  return permitidas.has(expressao)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pacotes = JSON.parse(execFileSync('npm', ['query', ':not(.dev)'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
  const externos = pacotes.filter((p) => p.location.includes('node_modules/') && !p.link)
  const recusados = externos.filter((p) => !licencaPermitida(p.license))
  for (const p of recusados) console.error(`✗ ${p.name}@${p.version}: ${JSON.stringify(p.license ?? 'sem licença')}`)
  console.log(`${externos.length} pacotes de produção conferidos, ${recusados.length} fora da lista.`)
  process.exit(recusados.length === 0 ? 0 : 1)
}
