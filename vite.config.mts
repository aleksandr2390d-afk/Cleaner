import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ['**/cleaner-*-test-*/**', '**/.cleaner-e2e-*/**', '**/release/**'],
      followSymlinks: false,
    },
  },
  build: { outDir: 'dist/ui', emptyOutDir: true },
})
