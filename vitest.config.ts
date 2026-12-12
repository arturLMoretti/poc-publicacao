// Testes do projeto inteiro (TRD §9): API contra PostgreSQL 18 de verdade, app com Testing Library, módulos compartilhados no Node.
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['api/src/**/*.ts', 'app/src/**/*.{ts,tsx}', 'compartilhado/src/**/*.ts'],
      // Gerados ou só de arranque: tipos do banco, ponto de entrada e gerador do OpenAPI.
      exclude: ['compartilhado/src/banco.ts', 'api/src/index.ts', 'api/src/openapi.ts', 'app/src/main.tsx'],
      reporter: ['text-summary', 'json-summary', 'cobertura'],
    },
    projects: [
      {
        test: {
          name: 'api',
          include: ['api/test/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['api/test/preparar-banco.ts'],
          testTimeout: 15_000,
        },
      },
      {
        plugins: [react()],
        resolve: { alias: { '@': fileURLToPath(new URL('./app/src', import.meta.url)) } },
        test: {
          name: 'app',
          include: ['app/test/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['app/test/preparar.ts'],
        },
      },
      {
        test: {
          name: 'compartilhado',
          include: ['compartilhado/test/**/*.test.ts', 'scripts/test/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
})
