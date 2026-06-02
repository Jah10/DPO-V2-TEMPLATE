import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'url'

// NOTE: We use import.meta.url instead of __dirname because __dirname
// is not available in ES modules (package.json has "type": "module").
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // @/components/... → src/components/...
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
