// Uso: node compress.mjs <pasta do glb2gltf.py>/car.gltf <saida.glb>
// Simplifica as peças pesadas, acerta os materiais e comprime. Usa as dependências de spikes/ (cd spikes && npm ci).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const require = createRequire(new URL('../../spikes/package.json', import.meta.url));
const load = async (n) => {
  const m = await import(pathToFileURL(require.resolve(n)).href);
  return m.default?.__esModule || !m.NodeIO ? { ...m.default, ...m } : m;
};
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, KHRMaterialsClearcoat } = await load('@gltf-transform/extensions');
const { dedup, prune, weld, textureCompress, meshopt } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await load('meshoptimizer');
const sharp = require('sharp');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

const [, , src, out] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(src);
const root = doc.getRoot();
const count = (p) => p.getIndices().getCount() / 3;
const total = () =>
  root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + count(p), 0);
const before = total();

// Triângulos desejados. A lataria, os vidros e as luzes ficam intactos.
const TARGET = [
  [/^Tyre/, 9000],
  [/^Caliper/, 1500],
  [/^Disc/, 2000],
  [/Engine2$/, 13000],
  [/Engine1$/, 9000],
  [/seat$/, 7000],
  [/interior2$/, 8000],
  [/rivet$/, 3500],
  [/screw$/, 2500],
  [/Shock/, 3500],
  [/Wipers$/, 900],
];
await doc.transform(dedup(), weld());
for (const mesh of root.listMeshes()) {
  const goal = TARGET.find(([re]) => re.test(mesh.getName()))?.[1];
  if (!goal) continue;
  const p = mesh.listPrimitives()[0];
  const get = (n) => p.getAttribute(n).getArray();
  const pos = get('POSITION');
  const nor = get('NORMAL');
  const uv = get('TEXCOORD_0');
  const n = pos.length / 3;
  const attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    attr.set(nor.subarray(i * 3, i * 3 + 3), i * 5);
    attr.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3);
  }
  const [idx, err] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(p.getIndices().getArray()), pos, 3, attr, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null,
    goal * 3, 0.05, ['Prune'],
  );
  console.log(mesh.getName().padEnd(20), count(p), '->', idx.length / 3, 'erro', err.toFixed(4));
  p.getIndices().setArray(idx);
}

const clearcoat = doc.createExtension(KHRMaterialsClearcoat);
for (const m of root.listMaterials()) {
  const name = m.getName();
  if (name === 'Livery')
    m.setExtension('KHR_materials_clearcoat',
      clearcoat.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0.06));
  if (name === 'Glass')
    m.setBaseColorTexture(null).setMetallicRoughnessTexture(null).setAlphaMode('BLEND')
      .setBaseColorFactor([0.02, 0.03, 0.04, 0.5]).setRoughnessFactor(0.05).setMetallicFactor(0);
  if (name === 'headlights') m.setEmissiveFactor([0.25, 0.25, 0.25]);
}
await doc.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(out, doc);
console.log('triângulos', before, '->', total(), '|', (fs.statSync(out).size / 1e6).toFixed(2), 'MB | malhas', root.listMeshes().length);
