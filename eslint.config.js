// Análise estática (TRD §9, "Problemas apontados no código" e "Complexidade por função").
// Falso alarme só se desliga na própria linha, com o motivo escrito (CLAUDE.md).
import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import security from 'eslint-plugin-security'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const limites = {
  complexity: ['error', 10],
  'max-depth': ['error', 4],
  'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
  'max-params': ['error', 4],
}

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'coverage/**', 'compartilhado/src/banco.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  security.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      ...limites,
      'no-console': ['error', { allow: ['error', 'warn'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // AM-016: SQL só com parâmetros. sql.raw e sql.lit só nas migrações.
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='sql'][property.name=/^(raw|lit)$/]",
          message: 'sql.raw e sql.lit só em db/migrations (AM-016). Use parâmetros do Kysely.',
        },
      ],
    },
  },
  {
    files: ['app/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    settings: { react: { version: 'detect' } },
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react/prop-types': 'off', // os tipos vêm do TypeScript
      'react/no-danger': 'error', // AM-017
    },
  },
  {
    // Componentes copiados do rede-social-eq (shadcn): ficam como vieram, para poder comparar com a origem.
    // O Label é genérico: quem usa passa o htmlFor, e a regra confere isso nas telas.
    files: ['app/src/components/ui/**'],
    rules: { 'react/no-unknown-property': 'off', 'jsx-a11y/label-has-associated-control': 'off' },
  },
  {
    // As migrações e os testes de banco montam SQL de propósito; os testes têm funções longas de cenário.
    files: ['db/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off', 'max-lines-per-function': 'off', 'no-restricted-syntax': 'off' },
  },
  {
    files: ['**/test/**/*.{ts,tsx}'],
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    // Scripts de linha de comando escrevem no terminal.
    files: ['scripts/**', 'db/migrar.ts', 'db/testes/**', 'api/src/openapi.ts'],
    rules: { 'no-console': 'off' },
  },
)
