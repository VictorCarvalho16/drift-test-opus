import type { Mesh } from 'three/webgpu';
import { expect, test } from 'vitest';
import type { Quality } from '../src/contracts';
import { createGround } from '../src/world/ground';
import { carUniform, type Stage } from '../src/world/stage';
import { createStreet } from '../src/world/street';
import { plainSurfaces } from '../src/world/surface';

const stage = (quality: Quality): Stage => ({
  quality,
  weather: 'seco',
  night: false,
  shadow: true,
  surfaces: plainSurfaces(),
  density: 1,
  glow: null,
  reflection: null,
  car: carUniform(),
});

test.each(['alto', 'medio', 'baixo'] as const)('todo piso das duas áreas recebe sombra: %s', (quality) => {
  const missing: string[] = [];
  let meshes = 0;
  for (const root of [createStreet(stage(quality)), createGround(stage(quality))])
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      meshes++;
      if (!mesh.receiveShadow) missing.push(`${root.type} ${mesh.geometry.type} ${mesh.id}`);
    });
  expect(meshes).toBeGreaterThan(5);
  expect(missing).toEqual([]);
});
