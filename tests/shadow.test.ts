import { describe, expect, it } from 'vitest';
import * as T from 'three/webgpu';
import { shadowCenter } from '../src/render/shadow';
import { SUN } from '../src/world';

describe('centro da sombra (VIS-03)', () => {
  it('anda em texels inteiros e fica a menos de um texel do carro', () => {
    const half = { x: 42, y: 30 };
    const view = new T.Matrix4().lookAt(new T.Vector3().copy(SUN), new T.Vector3(), new T.Vector3(0, 1, 0));
    const [right, up, back] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
    view.extractBasis(right, up, back);
    for (const texels of [4096, 2048, 1024])
      for (let i = 0; i < 50; i++) {
        const car = new T.Vector3(i * 3.17 - 60, 0, 40 - i * 1.93);
        const c = shadowCenter(car.clone(), new T.Vector3().copy(SUN), half, texels);
        for (const [axis, size] of [
          [right, half.x],
          [up, half.y],
        ] as const) {
          const n = (c.dot(axis) * texels) / (size * 2);
          expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-4);
        }
        expect(c.distanceTo(car)).toBeLessThan((half.x * 2) / texels);
      }
  });
});
