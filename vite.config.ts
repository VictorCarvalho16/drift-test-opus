import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** O visualizador de artifacts não serve `.glb`: o modelo vai como texto em JSON. */
const carAsJson = (dir: string): Plugin => ({
  name: 'car-as-json',
  closeBundle() {
    const glb = `${dir}/assets/car.glb`;
    writeFileSync(`${dir}/assets/car.json`, JSON.stringify([readFileSync(glb).toString('base64')]));
    rmSync(glb);
  },
});

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  const outDir = artifact ? 'dist-artifact' : 'dist';
  return {
    // Caminhos relativos: o jogo também roda dentro de uma subpasta
    base: './',
    build: { target: 'esnext', chunkSizeWarningLimit: 2500, outDir },
    define: { 'import.meta.env.VITE_CAR_FILE': JSON.stringify(artifact ? 'car.json' : 'car.glb') },
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    plugins: artifact ? [carAsJson(outDir)] : [],
  };
});
