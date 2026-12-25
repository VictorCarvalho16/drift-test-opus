import { defineConfig } from '@playwright/test';

/** Roda contra o build. Sem placa de vídeo, o Chromium desenha por software: use só para função, nunca para FPS. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  workers: 2,
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4174',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npx vite preview --port 4174 --strictPort', port: 4174 },
});
