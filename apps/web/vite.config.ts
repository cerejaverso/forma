import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxy = {
  '/api': {
    target: process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:8787',
    changeOrigin: true,
    ws: true,
  },
} as const

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    cors: true,
    proxy: apiProxy,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
    cors: true,
    proxy: apiProxy,
  },
})
