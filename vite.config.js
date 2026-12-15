import { defineConfig } from 'vite';

export default defineConfig({
  // relative asset paths so the build works under https://<user>.github.io/<repo>/
  base: './',
  server: { port: 5173, open: false },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
});
