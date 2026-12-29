import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'bundle',
    emptyOutDir: true,
    sourcemap: false
  },
  server: {
    port: 5173,
    open: false
  }
});
