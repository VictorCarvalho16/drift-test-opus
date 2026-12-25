import { defineConfig } from 'vite'; export default defineConfig({ build: { target: 'esnext', rolldownOptions: { input: ['01-physics/index.html', '02-render/index.html'] } } });
