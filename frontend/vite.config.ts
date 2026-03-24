import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // auth-service (port 3002)
      '/api/auth': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
      '/api/policies': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
      // workspace-service (port 3001)
      '/api/documents': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      // collab-service WebSocket (port 3003)
      '/ws': {
        target: 'ws://localhost:3003',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
