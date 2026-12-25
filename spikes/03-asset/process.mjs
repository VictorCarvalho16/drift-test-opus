// Uso: node process.mjs <CarConcept.gltf> <saida.glb>. Remove marcas, variantes e vidro com transmissão; alinha rodas; simplifica e comprime.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplifyPrimitive, textureCompress, meshopt, flatten } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'node:fs';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [, , src, out] = process.argv; const doc = await io.read(src), root = doc.getRoot();
const tri = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount())/3, 0); const before = tri();
const flat = (c, s = 8) => sharp({ create: { width: s, height: s, channels: 3, background: c } }).png().toBuffer();
for (const t of root.listTextures()) { const u = t.getURI() + t.getName(); if (/Khronos_C|Tireside_C/.test(u)) { t.setImage(await flat('#0b0b0c')).setMimeType('image/png'); console.log('marca removida', u); } if (/Tireside_N/.test(u)) { t.setImage(await flat({ r: 128, g: 128, b: 255 })).setMimeType('image/png'); console.log('marca removida', u); } }
for (const e of root.listExtensionsUsed()) if (['KHR_materials_variants', 'KHR_materials_transmission', 'KHR_materials_iridescence'].includes(e.extensionName)) e.dispose();
for (const m of root.listMaterials()) if (m.getName() === 'Glass') m.setAlphaMode('BLEND').setBaseColorFactor([.02, .03, .04, .55]).setRoughnessFactor(.05).setMetallicFactor(0);
for (const n of root.listNodes()) { if (['License Plate', 'InteriorSteeringEmblem'].includes(n.getName())) n.dispose(); }
const byName = Object.fromEntries(root.listNodes().map(n => [n.getName(), n])); for (const side of ['L', 'R']) { console.log('rot original', side, byName['WheelFront' + side].getRotation().map(x => +x.toFixed(3)), byName['WheelRear' + side].getRotation().map(x => +x.toFixed(3))); byName['WheelFront' + side].setRotation(byName['WheelRear' + side].getRotation()); }
await doc.transform(dedup(), prune(), weld());
// A simplificação só mede posição e estraga as normais da carroceria: painéis externos ficam intactos.
for (const n of root.listNodes()) { const k = n.getName(); if (n.getMesh() && (/Wipers|^Interior|Rim|BrakePad|HoodInterior/.test(k))) for (const p of n.getMesh().listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: /Wipers/.test(k) ? 0.1 : 0.5, error: /Wipers/.test(k) ? 0.02 : 0.002 }); }
await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc); console.log('triângulos', before | 0, '->', tri() | 0, '| arquivo', (fs.statSync(out).size/1e6).toFixed(2), 'MB | malhas', root.listMeshes().length, 'materiais', root.listMaterials().length, 'ext', root.listExtensionsUsed().map(e => e.extensionName).join(','));
