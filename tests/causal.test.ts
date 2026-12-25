import { beforeAll, describe, expect, test } from 'vitest';
import { createSnapshot, neutralInput, type SetupParams } from '../src/contracts';
import { DT } from '../src/sim';
import { initPhysics, makeSim } from './helpers/drive';

/** Testes causais: um ajuste por vez, sem nenhuma assistência e com comando fixo (PHYSICS_SPEC 9, item 10). */
beforeAll(initPhysics);
const falling = (v: number[]): boolean => v.every((x, i) => i === 0 || x < v[i - 1]);

/** Curva leve em 2ª, acelerador subindo de 0 a 100% em 4 s. Devolve o acelerador em que a traseira escorrega. */
function throttleToSlide(p: Partial<SetupParams>): number {
  const sim = makeSim(p, 9, 2);
  const s = createSnapshot();
  for (let i = 0; i < 240 * 4; i++) {
    const throttle = i / 960;
    sim.step({ ...neutralInput(), gear: 2, throttle, steer: 0.2 });
    sim.read(s);
    if (i > 60 && s.wheels[2].sliding && s.wheels[3].sliding) return throttle;
  }
  return 1.01;
}
/** Maior força lateral da frente enquanto a direção abre devagar a 65 km/h. */
function frontGrip(p: Partial<SetupParams>): number {
  const sim = makeSim(p, 18, 3);
  const s = createSnapshot();
  let best = 0;
  for (let i = 0; i < 240 * 4; i++) {
    sim.step({ ...neutralInput(), gear: 3, throttle: 0.35, steer: (i / 960) * 0.5 });
    sim.read(s);
    if (i > 100) best = Math.max(best, Math.abs(s.wheels[0].fy + s.wheels[1].fy));
  }
  return best;
}
/**
 * Diferença média de velocidade entre as rodas traseiras em curva fechada com meio acelerador.
 * Com mais torque o LSD trava por completo e se iguala ao soldado, como deve ser.
 */
function rearSpread(p: Partial<SetupParams>): number {
  const sim = makeSim(p, 6, 1);
  const s = createSnapshot();
  let sum = 0;
  const n = Math.round(1.2 / DT);
  for (let i = 0; i < n; i++) {
    sim.step({ ...neutralInput(), gear: 1, throttle: 0.4, steer: 0.35 });
    sim.read(s);
    sum += Math.abs(s.wheels[2].omega - s.wheels[3].omega) * 0.34;
  }
  return sum / n;
}

describe('ajustes da Fase 1 mudam o carro pelo caminho físico', () => {
  test('potência: quanto maior, menos acelerador para soltar a traseira', () => {
    const v = [200, 270, 400, 600].map((powerCv) => throttleToSlide({ powerCv }));
    console.log('potência → acelerador', v);
    expect(falling(v)).toBe(true);
  });
  test('camber dianteiro: a aderência sobe até um ponto e depois cai', () => {
    const v = [0, -2, -4, -6, -8].map((camberFrontDeg) => frontGrip({ camberFrontDeg }));
    console.log('camber → força lateral', v);
    expect(falling(v.slice(1))).toBe(true);
    expect(v[1]).toBeGreaterThan(v[0]);
    expect(v[1] / v[4]).toBeGreaterThan(1.05);
  });
  test('diferencial: aberto deixa uma roda girar sozinha; soldado iguala as duas', () => {
    const v = (['open', 'lsd', 'welded'] as const).map((diff) => rearSpread({ diff }));
    console.log('diferencial → diferença de giro (m/s)', v);
    expect(falling(v)).toBe(true);
    expect(v[2]).toBeLessThan(0.05);
    expect(v[0] / v[1]).toBeGreaterThan(1.5);
  });
});
