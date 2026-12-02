// vite.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const API_PORT = Number(process.env.API_PORT ?? 8787);

export default defineConfig({
  // Relative asset paths: the same build works on GitHub Pages (/<repo>/), a sub-folder, or the Node server root.
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': `http://127.0.0.1:${API_PORT}`,
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // styles.test.ts reads src/styles.css via ?raw; without this Vitest stubs CSS as empty.
    css: true,
  },
});
