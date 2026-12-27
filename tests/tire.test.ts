import { describe, expect, test } from 'vitest';
import {
  buildTire,
  camberLatFactor,
  COMPOUNDS,
  curve,
  lateralPeakScale,
  loadFactor,
  loadFactorLong,
  PRESSURE_OPTIMUM,
  tireForce,
  type TireForce,
} from '../src/sim/tire';

const out: TireForce = { fx: 0, fy: 0, rho: 0, use: 0 };

describe('pneu (PHYSICS_SPEC 9, item 5)', () => {
  test.each([1, 2, 3] as const)('composto %i: pico no slip certo (±5%) e valor 1', (id) => {
    const wet = buildTire(id, 'molhado', 28);
    for (const axis of [COMPOUNDS[id].long, COMPOUNDS[id].lat, wet.long, wet.lat]) {
      let best = 0;
      let at = 0;
      for (let r = 0; r < 5; r += 0.001) {
        const y = curve(axis, r);
        if (y > best) {
          best = y;
          at = r;
        }
      }
      expect(at).toBeGreaterThan(0.95);
      expect(at).toBeLessThan(1.05);
      expect(best).toBeCloseTo(1, 3);
    }
  });

  test('simétrico, dentro do limite combinado e nunca a favor do deslizamento', () => {
    const t = COMPOUNDS[2];
    for (let sx = -3; sx <= 3; sx += 0.13)
      for (let sy = -3; sy <= 3; sy += 0.13) {
        tireForce(t, sx, sy, 4000, 3600, out);
        const { fx, fy } = out;
        expect(Math.hypot(fx / 4000, fy / 3600)).toBeLessThanOrEqual(1 + 1e-9);
        expect(fx * sx + fy * sy).toBeGreaterThanOrEqual(0);
        tireForce(t, -sx, -sy, 4000, 3600, out);
        expect(out.fx).toBeCloseTo(-fx, 6);
        expect(out.fy).toBeCloseTo(-fy, 6);
      }
  });

  test('na água, menos atrito em todos e o macio perde mais: a ordem se inverte', () => {
    const mu = (w: 'seco' | 'molhado') =>
      ([1, 2, 3] as const).map((id) => buildTire(id, w, PRESSURE_OPTIMUM).lat.mu);
    const [dry, wet] = [mu('seco'), mu('molhado')];
    expect(dry[0] < dry[1] && dry[1] < dry[2]).toBe(true);
    expect(wet).toEqual([0.62, 0.57, 0.48]);
    dry.forEach((x, i) => expect(wet[i]).toBeLessThan(0.7 * x));
  });

  test('pressão: o atrito quase não muda; em carro leve, mais cheio, pico mais tarde', () => {
    const mu = (psi: number) => buildTire(2, 'seco', psi).lat.mu;
    expect(mu(32)).toBe(COMPOUNDS[2].lat.mu);
    for (const psi of [18, 25, 38, 45]) expect(mu(psi)).toBeLessThan(mu(32));
    expect(mu(18)).toBeGreaterThan(0.97 * mu(32));
    for (const load of [2000, 4000, 6000])
      expect(lateralPeakScale(load, 45)).toBeGreaterThan(lateralPeakScale(load, 32));
    // Sem medida abaixo de 28 psi, o valor para ali
    expect(lateralPeakScale(4000, 18)).toBe(lateralPeakScale(4000, 28));
  });

  test('atrito cai com a carga e o camber tem um ponto ótimo', () => {
    for (const f of [loadFactor, loadFactorLong]) expect(f(5000)).toBeLessThan(f(3000));
    const best = camberLatFactor((2.5 * Math.PI) / 180);
    expect(best).toBe(1);
    expect(camberLatFactor(0)).toBeLessThan(best);
    expect(camberLatFactor(0.14)).toBeLessThan(best);
  });
});
