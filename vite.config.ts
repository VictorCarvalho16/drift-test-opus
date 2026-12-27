import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** O visualizador de artifacts não serve `.glb`: modelo, som, texturas e decodificador vão como texto em JSON. */
const assetsAsJson = (dir: string): Plugin => ({
  name: 'assets-as-json',
  closeBundle() {
    const files = readdirSync(`${dir}/assets`, { recursive: true, encoding: 'utf8' });
    for (const f of files.filter((n) => /\.(glb|mp3|ktx2|wasm)$|basis_transcoder.*\.js$/.test(n))) {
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
    // Só as páginas do jogo: os spikes têm outra cópia do three, e duas cópias quebram os materiais
    optimizeDeps: { entries: ['index.html', 'dev/world.html'] },
    build: { target: 'esnext', chunkSizeWarningLimit: 2500, outDir },
    define: { 'import.meta.env.VITE_ASSETS_AS_JSON': JSON.stringify(artifact ? 'sim' : '') },
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    plugins: artifact ? [assetsAsJson(outDir)] : [],
  };
});
