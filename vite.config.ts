import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' damit die App unter https://<user>.github.io/<repo>/ läuft
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
})
