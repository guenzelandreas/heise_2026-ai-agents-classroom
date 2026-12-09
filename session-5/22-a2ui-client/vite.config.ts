import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5122, strictPort: true },
  build: { chunkSizeWarningLimit: 1500 },
});
