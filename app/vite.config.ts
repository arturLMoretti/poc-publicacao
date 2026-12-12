import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// `@/` aponta para src/ (usado pelos componentes do shadcn copiados do rede-social-eq).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [react(), tailwindcss()],
  // No desenvolvimento, a API roda na porta 3000 e o Vite repassa /api para ela, como o Caddy faz na VM.
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
