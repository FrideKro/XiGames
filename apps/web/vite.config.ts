import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router') ||
            id.includes('/zustand/')
          ) {
            return 'vendor-react';
          }
          if (
            id.includes('/motion/') ||
            id.includes('/motion-dom/') ||
            id.includes('/motion-utils/') ||
            id.includes('/framer-motion/') ||
            id.includes('/lucide-react/')
          ) {
            return 'vendor-ui';
          }
          if (
            id.includes('/socket.io-client/') ||
            id.includes('/engine.io-client/') ||
            id.includes('/qrcode/')
          ) {
            return 'vendor-net';
          }
        }
      }
    }
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://127.0.0.1:3000',
        ws: true,
        changeOrigin: true
      }
    }
  }
});
