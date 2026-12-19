import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** Browser-only renderer preview. Electron continues to use electron.vite.config.ts. */
export default defineConfig({
  root: 'src/renderer',
  plugins: [react(), tailwindcss()]
})
