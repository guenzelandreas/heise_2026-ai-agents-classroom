import { defineConfig } from 'vite';

// The web client lives in web/. /api goes to the agent server, so the browser needs no CORS.
export default defineConfig({
  root: 'web',
  server: { port: 5123, strictPort: true, proxy: { '/api': 'http://localhost:4123' } },
  build: { chunkSizeWarningLimit: 1500 },
});
