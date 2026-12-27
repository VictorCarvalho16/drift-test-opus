import * as T from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import transcoderJs from 'three/addons/libs/basis/basis_transcoder.js?url';
import transcoderWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url';
import type { Quality } from '../contracts';
import { fetchAsset, fetchFile } from '../files';
import { plainSurfaces, type SurfaceName, type Surfaces } from '../world';

export const SURFACE_CREDITS =
  'Texturas do Poly Haven (polyhaven.com), CC0 1.0: "Asphalt Track", de Dimitrios Savva; "Painted Plaster Wall", ' +
  'de Amal Kumar; "Concrete Wall 008", de Dario Barresi e Charlotte Baglioni. Modificadas: canais juntados, ' +
  'manchas largas retiradas e tamanho reduzido.';

/** A câmera chega a menos de 1 m do asfalto; das paredes e muretas ela fica longe, e 1024 px sobram. */
export const surfaceFiles = (quality: Quality): Record<SurfaceName, string> => ({
  asphalt: `asphalt-${quality === 'alto' ? 2048 : 1024}`,
  plaster: 'plaster-1024',
  concrete: 'concrete-1024',
});

/**
 * Baixa as texturas de superfície no formato comprimido que a placa aceita.
 * Se algo falhar, o jogo abre com superfícies lisas: perder o grão não justifica parar tudo.
 */
export async function loadSurfaces(renderer: T.WebGPURenderer, quality: Quality): Promise<Surfaces> {
  const manager = new T.LoadingManager();
  const loader = new KTX2Loader(manager).setWorkerLimit(3).detectSupport(renderer);
  const blobs: string[] = [];
  try {
    // O decodificador passa pelo mesmo caminho dos outros arquivos, que no artifact vêm como JSON
    const [js, wasm] = await Promise.all(
      [transcoderJs, transcoderWasm].map(async (url) =>
        URL.createObjectURL(new Blob([await fetchFile(url)])),
      ),
    );
    blobs.push(js, wasm);
    loader.setTranscoderPath('basis/');
    manager.setURLModifier((url) => (url.endsWith('.wasm') ? wasm : url.endsWith('.js') ? js : url));
    const sharpness = Math.min(8, renderer.getMaxAnisotropy());
    const load = async ([name, file]: [string, string]): Promise<[string, T.Texture]> => {
      const data = await fetchAsset(`textures/${file}.ktx2`);
      const map = await new Promise<T.Texture>((done, fail) => loader.parse(data, done, fail));
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = sharpness;
      return [name, map];
    };
    const maps = await Promise.all(Object.entries(surfaceFiles(quality)).map(load));
    return Object.fromEntries(maps) as unknown as Surfaces;
  } catch (e) {
    console.warn('Texturas não carregaram; as superfícies ficam lisas.', e);
    return plainSurfaces();
  } finally {
    loader.dispose();
    for (const url of blobs) URL.revokeObjectURL(url);
  }
}
