import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages uses relative './' under /va-dunu/; Vercel sets VITE_BASE_PATH='/'
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  // Compile an exact preview deployment hostname; public/main builds cannot opt in accidentally.
  define: {
    __VA_DUNU_PILOT_HOST__: JSON.stringify(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='integration/hosting-native-experience'&&process.env.VITE_VA_DUNU_HOSTING_PILOT==='true'&&/^[a-z0-9-]+\.vercel\.app$/.test(process.env.VERCEL_URL??'')?process.env.VERCEL_URL:''),
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
