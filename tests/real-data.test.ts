import { describe, expect, test } from 'vitest';
import { CAR } from '../src/sim/spec';
import {
  COMPOUNDS,
  curve,
  lateralPeakScale,
  loadFactor,
  loadFactorLong,
  pressureGrip,
} from '../src/sim/tire';
import { steadyDrift, type MeasuredCar } from './helpers/steady-drift';

/** O modelo comparado com medidas publicadas. Fontes, com página e figura: docs/PHYSICS_SPEC.md, 3.1 e 5.1. */
describe('drift medido em pista: MARTY, Stanford (AVEC 2018)', () => {
  const marty: MeasuredCar = { mass: 1700, a: 1.392, b: 1.008, cg: 0.45, track: 1.6, rearTransfer: 0.75 };
  // Raio (m), velocidade (m/s) e esterço (°) lidos dos gráficos, com o carro a 40° de ângulo
  test.each([
    [7, 7.2, -25],
    [20, 12, -35],
  ])('raio de %i m', (radius, speed, steer) => {
    const d = steadyDrift(marty, COMPOUNDS[1], radius, 40);
    console.log(`MARTY, R ${radius}: ${d.speed.toFixed(2)} m/s, ${d.steerDeg.toFixed(1)}°`);
    expect(Math.abs(d.speed / speed - 1)).toBeLessThan(0.08);
    expect(Math.abs(d.steerDeg - steer)).toBeLessThan(4);
  });
});

describe('pneu medido em máquina', () => {
  test('Goodyear: o pico lateral cai com a carga', () => {
    // Atrito a 2, 4, 6, 8 e 10 kN, a 33 psi, em relação ao de 4 kN
    const measured = [1.41, 1.31, 1.21, 1.115, 1.035].map((mu) => mu / 1.31);
    measured.forEach((m, i) => {
      const load = 2000 * (i + 1);
      expect(Math.abs(loadFactor(load) / loadFactor(4000) - m)).toBeLessThan(0.04);
    });
    // De frente cai menos que de lado
    expect(loadFactorLong(8000)).toBeGreaterThan(loadFactor(8000));
  });
  test('Goodyear e Milliken: com mais carga, o pico lateral chega mais tarde', () => {
    const later = (load: number, than: number): number =>
      lateralPeakScale(load, 33) / lateralPeakScale(than, 33);
    const goodyear = [1.07, 1.19, 1.37];
    [6000, 8000, 10000].forEach((load, i) =>
      expect(Math.abs(later(load, 4000) / goodyear[i] - 1)).toBeLessThan(0.05),
    );
    // Milliken: 5,6° com 900 lbf, 6,0° com 1350 e 6,7° com 1800
    expect(Math.abs(later(6005, 4003) / (6 / 5.6) - 1)).toBeLessThan(0.05);
    expect(Math.abs(later(8007, 4003) / (6.7 / 5.6) - 1)).toBeLessThan(0.05);
  });
  test('Goodyear: de 33 para 45 psi o atrito quase não muda e a rigidez cai em carro leve', () => {
    expect(Math.abs(pressureGrip(41) / pressureGrip(33) - 1)).toBeLessThan(0.01);
    // Rigidez de curva relativa à de 6 kN a 33 psi, lida da figura 9: o pneu fica mais mole a 4 kN
    const softer = (load: number): number => lateralPeakScale(load, 33) / lateralPeakScale(load, 45);
    expect(Math.abs(softer(4000) - (1 - 0.41) / (1 - 0.23))).toBeLessThan(0.05);
    expect(Math.abs(softer(6000) - (1 - 0.15) / 1)).toBeLessThan(0.05);
    expect(Math.abs(softer(10000) - 1.16 / 1.11)).toBeLessThan(0.05);
  });
  test('Toyota Supra em drift: deslizando a uns 57°, sobra de 81 a 88% do pico', () => {
    const left = curve(COMPOUNDS[2].lat, Math.tan(1) / COMPOUNDS[2].lat.peakSlip);
    expect(left).toBeGreaterThan(0.81);
    expect(left).toBeLessThan(0.88);
  });
});

describe('diferencial medido', () => {
  test('LSD: bloqueio das rampas de 40° e 50° na tabela da Drexler, pré-carga de carro de rua', () => {
    expect(CAR.lsdAccel).toBeCloseTo(0.6, 2);
    expect(CAR.lsdDecel).toBeCloseTo(0.42, 2);
    expect(CAR.lsdPreload).toBeGreaterThanOrEqual(40);
    expect(CAR.lsdPreload).toBeLessThanOrEqual(52);
  });
  test('aberto: a roda com apoio recebe até 1,2 vez o torque da outra', () => {
    expect((1 + CAR.openLock) / (1 - CAR.openLock)).toBeCloseTo(1.2, 1);
  });
});
