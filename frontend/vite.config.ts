import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Dev-only: mirrors the single-origin setup FastAPI provides in production
    // (see backend/app/main.py), so the frontend never needs CORS handling.
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
