import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Base path for the built app. Defaults to '/' (single-server mode and
  // local dev). The GitHub Pages build sets VITE_BASE_PATH=/lablink-fullstack/
  // so the app can live under the repo's Pages subpath.
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
