import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    strictPort: true,
    host: true, // agar bisa dibuka dari HP di jaringan Wi-Fi yang sama
    proxy: {
      '/api': 'http://127.0.0.1:5050',
    },
  },
  preview: {
    port: 4174,
    host: true,
    proxy: {
      '/api': 'http://127.0.0.1:5050',
    },
  },
});
