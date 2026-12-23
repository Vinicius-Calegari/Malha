import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Caminho relativo: funciona no GitHub Pages sem depender do nome do repositório.
  base: './',
  plugins: [react()],
})
