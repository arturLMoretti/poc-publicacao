// Metas de qualidade que barram a entrega (TRD §9, "Metas de qualidade do código"). Para na primeira que falhar.
//   npm run qualidade                 compara com origin/main
//   BASE_QUALIDADE=main npm run qualidade
// Precisa de TESTE_PG_URL (PostgreSQL 18 só de teste) e do diff-cover (pip install diff-cover).
import { spawnSync } from 'node:child_process'

const base = process.env.BASE_QUALIDADE ?? 'origin/main'
const cobertura = 'coverage/cobertura-coverage.xml'

// Partes críticas: publicação, registro, permissões e retirada, com 95% das linhas alteradas.
const criticas = ['api/src/**/publicacao*', 'api/src/**/registro*', 'api/src/**/permissoes*', 'api/src/**/retirada*']

// Licenças permitidas pelo CLAUDE.md (seção Stack).
const licencas = ['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'PostgreSQL'].join(';')

const etapas = [
  ['Tipos', 'npm', ['run', 'tipos']],
  ['Lint, complexidade e segurança', 'npm', ['run', 'lint']],
  ['Duplicação (até 3%)', 'npx', ['jscpd']],
  ['Testes com cobertura', 'npx', ['vitest', 'run', '--coverage']],
  ['Cobertura das linhas alteradas na API (90%)', 'diff-cover', [cobertura, `--compare-branch=${base}`, '--fail-under=90', '--include', 'api/src/**']],
  ['Cobertura das linhas alteradas no app (80%)', 'diff-cover', [cobertura, `--compare-branch=${base}`, '--fail-under=80', '--include', 'app/src/**', 'compartilhado/src/**']],
  ['Cobertura das partes críticas (95%)', 'diff-cover', [cobertura, `--compare-branch=${base}`, '--fail-under=95', '--include', ...criticas]],
  ['Falhas altas nas dependências de produção', 'npm', ['audit', '--omit=dev', '--audit-level=high']],
  ['Licenças das dependências de produção', 'npx', ['license-checker', '--production', '--excludePrivatePackages', '--summary', '--onlyAllow', licencas]],
]

for (const [nome, comando, argumentos] of etapas) {
  console.log(`\n▶ ${nome}`)
  const { status, error } = spawnSync(comando, argumentos, { stdio: 'inherit' })
  if (error || status !== 0) {
    console.error(`\n✗ Meta não cumprida: ${nome}. A entrega para aqui.`)
    process.exit(1)
  }
}
console.log('\n✓ Todas as metas que barram a entrega passaram.')
