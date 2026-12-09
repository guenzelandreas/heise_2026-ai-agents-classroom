import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  server: {
    port: 5119,
    strictPort: true,
    // The page and the agent look like one origin to the browser: no CORS needed.
    proxy: { '/agent': 'http://localhost:4119' },
  },
});
