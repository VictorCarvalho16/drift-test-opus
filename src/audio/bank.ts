import { fetchAsset } from '../files';
import table from './bank.json';

/** Trecho do motor em rotação fixa, que se repete sem emenda. */
export interface EngineLoop {
  rpm: number;
  /** Com carga (acelerador) ou pé fora. */
  on: boolean;
  samples: Float32Array;
}
export type HitName = keyof typeof table.hits;
/** Ruído contínuo do pneu: cantando no seco e jogando água no molhado. */
export type SurfaceName = keyof typeof table.surfaces;
export interface SoundBank {
  rate: number;
  on: EngineLoop[];
  off: EngineLoop[];
  hits: Record<HitName, Float32Array>;
  surfaces: Record<SurfaceName, Float32Array>;
}

/** Gravações reais preparadas por `tools/engine-sound/`. Todos os trechos vêm em um arquivo só. */
export async function loadSoundBank(): Promise<SoundBank> {
  const file = await fetchAsset('sound.mp3');
  // Taxa fixa: os trechos têm um número exato de amostras por ciclo do motor
  const { decodeAudioData } = OfflineAudioContext.prototype;
  const audio = await decodeAudioData.call(new OfflineAudioContext(1, 1, table.rate), file);
  const pcm = audio.getChannelData(0);
  // Cada navegador atrasa o MP3 de um jeito: um estalo no começo do arquivo mostra quanto
  let shift = 0;
  for (let i = 0; i < table.rate * 0.12; i++) if (Math.abs(pcm[i]) > Math.abs(pcm[shift])) shift = i;
  const cut = (r: { start: number; length: number }): Float32Array =>
    pcm.slice(shift + r.start, shift + r.start + r.length);
  const loops = table.loops.map((l) => ({ rpm: l.rpm, on: l.on, samples: cut(l) }));
  return {
    rate: table.rate,
    on: loops.filter((l) => l.on),
    off: loops.filter((l) => !l.on),
    hits: Object.fromEntries(
      Object.entries(table.hits).map(([name, r]) => [name, cut(r)]),
    ) as SoundBank['hits'],
    surfaces: { squeal: cut(table.surfaces.squeal), water: cut(table.surfaces.water) },
  };
}
