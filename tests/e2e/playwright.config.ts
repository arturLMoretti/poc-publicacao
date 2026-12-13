// Playwright de ponta a ponta (TRD §9): roda o fluxo de envio e publicação contra um ambiente já no ar, nunca contra
// produção. Só roda com E2E_URL apontando para a homologação; não sobe servidor nem banco.
import { defineConfig, devices } from '@playwright/test'

const endereco = process.env.E2E_URL
if (!endereco) throw new Error('Defina E2E_URL com o endereço da homologação (veja tests/e2e/README.md).')

export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: endereco, trace: 'retain-on-failure', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
