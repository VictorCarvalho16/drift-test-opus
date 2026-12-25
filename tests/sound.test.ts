import { describe, expect, test } from 'vitest';
import { LOOP_RATE, LOOP_RPMS, renderEngineLoop } from '../src/audio/engine-loops';

/** Força de uma ordem do motor: 1 = uma vez por volta. */
function order(x: Float32Array, rpm: number, n: number): number {
  const w = (2 * Math.PI * n * rpm) / 60 / LOOP_RATE;
  let re = 0;
  let im = 0;
  for (let i = 0; i < x.length; i++) {
    re += x[i] * Math.cos(w * i);
    im += x[i] * Math.sin(w * i);
  }
  return Math.hypot(re, im) / x.length;
}

describe('som do motor 6 em linha', () => {
  const loops = LOOP_RPMS.flatMap((r) => [0, 1].map((load) => ({ load, ...renderEngineLoop(r, load) })));

  test('nota principal é a 3ª ordem (3 explosões por volta), não a 2ª de um 4 cilindros', () => {
    for (const l of loops) {
      const third = order(l.samples, l.rpm, 3) + order(l.samples, l.rpm, 6) + order(l.samples, l.rpm, 9);
      const four = order(l.samples, l.rpm, 2) + order(l.samples, l.rpm, 4) + order(l.samples, l.rpm, 8);
      expect(third, `${l.rpm} rpm, carga ${l.load}`).toBeGreaterThan(four * 4);
    }
  });

  test('os dois coletores desiguais dão a meia nota (ordens 1,5 e 4,5)', () => {
    for (const l of loops.filter((x) => x.load === 1)) {
      const half = order(l.samples, l.rpm, 1.5) + order(l.samples, l.rpm, 4.5);
      expect(half).toBeGreaterThan(order(l.samples, l.rpm, 2) * 1.5);
      // Se a ordem 1,5 passar da 3ª, o motor soa como um 3 cilindros
      expect(order(l.samples, l.rpm, 3), `${l.rpm} rpm`).toBeGreaterThan(order(l.samples, l.rpm, 1.5) * 1.5);
    }
  });

  test('trechos emendam sem estalo, sem saturar e na rotação pedida', () => {
    loops.forEach((l, i) => {
      const x = l.samples;
      let step = 0;
      let top = 0;
      for (let j = 1; j < x.length; j++) {
        step = Math.max(step, Math.abs(x[j] - x[j - 1]));
        top = Math.max(top, Math.abs(x[j]));
      }
      expect(Math.abs(x[0] - x[x.length - 1])).toBeLessThanOrEqual(step);
      expect(top).toBeLessThan(1);
      expect(Math.abs(l.rpm / LOOP_RPMS[i >> 1] - 1)).toBeLessThan(0.001);
    });
  });

  test('com acelerador o som é mais agudo que sem', () => {
    const bright = (x: Float32Array): number => {
      let a = 0;
      let b = 0;
      for (let i = 1; i < x.length; i++) {
        a += (x[i] - x[i - 1]) ** 2;
        b += x[i] ** 2;
      }
      return a / b;
    };
    for (let i = 0; i < loops.length; i += 2)
      expect(bright(loops[i + 1].samples)).toBeGreaterThan(bright(loops[i].samples) * 1.5);
  });
});
