import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** O visualizador de artifacts não serve `.glb`: modelo e som vão como texto em JSON. */
const assetsAsJson = (dir: string): Plugin => ({
  name: 'assets-as-json',
  closeBundle() {
    for (const f of readdirSync(`${dir}/assets`).filter((n) => /\.(glb|mp3)$/.test(n))) {
      const path = `${dir}/assets/${f}`;
      writeFileSync(`${path}.json`, JSON.stringify([readFileSync(path).toString('base64')]));
      rmSync(path);
    }
  },
});

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  const outDir = artifact ? 'dist-artifact' : 'dist';
  return {
    // Caminhos relativos: o jogo também roda dentro de uma subpasta
    base: './',
    build: { target: 'esnext', chunkSizeWarningLimit: 2500, outDir },
    define: { 'import.meta.env.VITE_ASSETS_AS_JSON': JSON.stringify(artifact ? 'sim' : '') },
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    plugins: artifact ? [assetsAsJson(outDir)] : [],
  };
});
