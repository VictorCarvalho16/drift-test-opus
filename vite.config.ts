import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'esnext', chunkSizeWarningLimit: 2500 },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
});
