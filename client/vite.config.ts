/// <reference types="node" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Port serveru (stejná proměnná jako na serveru) – umožní pustit druhou instanci vedle běžící.
const serverPort = process.env.GSW_PORT ?? '5170';
const clientPort = Number(process.env.GSW_CLIENT_PORT ?? 5173);

export default defineConfig({
  plugins: [react()],
  // Lokální nástroj, jeden bundle je v pořádku.
  build: { chunkSizeWarningLimit: 1500 },
  server: {
    host: '127.0.0.1',
    port: clientPort,
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${serverPort}`,
    },
  },
});
