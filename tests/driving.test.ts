import { beforeAll, describe, expect, test } from 'vitest';
import {
  ASSIST_PRESETS,
  createSnapshot,
  neutralControls,
  radToDeg,
  type AssistConfig,
  type RawControls,
} from '../src/contracts';
import { DriverAssist, DT } from '../src/sim';
import { initPhysics, keyboardPilot, makeSim, setupWith } from './helpers/drive';

beforeAll(initPhysics);

/** Roda uma sequência de teclas e devolve o maior ângulo e o estado final. */
function play(steps: [number, Partial<RawControls>][], cfg: AssistConfig, speed = 0, gear = 1) {
  const sim = makeSim({}, speed, gear);
  const help = new DriverAssist();
  const s = createSnapshot();
  help.reset(gear);
  sim.read(s);
  let max = 0;
  for (const [seconds, keys] of steps)
    for (let i = 0; i < seconds * 240; i++) {
      sim.step(help.update({ ...neutralControls(), ...keys }, s, setupWith(), cfg, DT));
      sim.read(s);
      max = Math.max(max, Math.abs(radToDeg(s.driftAngle)));
    }
  return { max, s, help };
}

describe('8. piloto de teclado mantém o drift por 10 s entre 20° e 45°', () => {
  test.each([
    [0.1, 1],
    [0.15, 1],
    [0.15, -1],
    [0.25, 1],
  ] as const)('reação de %f s, lado %i', (lag, side) => {
    const r = keyboardPilot({ lag, side });
    expect(r.spun).toBe(false);
    expect(r.holdSeconds).toBeGreaterThan(10);
    expect(r.inBand).toBeGreaterThan(0.95);
    expect(r.recoveredIn).not.toBeNull();
  });
  test('nível Intermediário também', () => {
    const r = keyboardPilot({ assist: ASSIST_PRESETS.intermediario });
    expect(r.inBand).toBeGreaterThan(0.95);
  });
  test('pior com o carro mal ajustado', () => {
    const bad = keyboardPilot({ setup: { diff: 'open', powerCv: 150, compoundRear: 3, camberFrontDeg: 0 } });
    expect(bad.inBand).toBeLessThan(0.2);
  });
});

test('segurar a tecla contrária troca o drift de lado em menos de 3 s', () => {
  const steps: [number, Partial<RawControls>][] = [
    [0.35, { steer: 1, handbrake: 1 }],
    [2, { steer: 1, throttle: 1 }],
  ];
  for (const cfg of [ASSIST_PRESETS.iniciante, ASSIST_PRESETS.intermediario]) {
    expect(radToDeg(play(steps, cfg, 15, 2).s.driftAngle)).toBeGreaterThan(20);
    const { s, max } = play([...steps, [3, { steer: -1, throttle: 1 }]], cfg, 15, 2);
    expect(radToDeg(s.driftAngle)).toBeLessThan(-20);
    expect(max).toBeLessThan(60);
  }
});

test('recupera um drift sem nenhuma assistência ao soltar os comandos', () => {
  const steps: [number, Partial<RawControls>][] = [
    [0.35, { steer: 1, handbrake: 1 }],
    [0.6, { steer: 1, throttle: 1 }],
    [3, {}],
  ];
  const { max, s } = play(steps, ASSIST_PRESETS.simulacao, 15, 2);
  expect(max).toBeGreaterThan(20);
  expect(max).toBeLessThan(90);
  expect(Math.abs(radToDeg(s.driftAngle))).toBeLessThan(5);
  expect(Math.abs(s.yawRate)).toBeLessThan(0.1);
});

test('Iniciante: acelerador e direção presos não rodam o carro; em Simulação, rodam', () => {
  const held: [number, Partial<RawControls>][] = [[6, { steer: 1, throttle: 1 }]];
  expect(play(held, ASSIST_PRESETS.iniciante, 15, 2).max).toBeLessThan(55);
  expect(play(held, ASSIST_PRESETS.simulacao, 15, 2).max).toBeGreaterThan(90);
});

test('com todas as ajudas desligadas, o relatório de interferência é zero', () => {
  const { help } = play([[2, { steer: 1, throttle: 1 }]], ASSIST_PRESETS.simulacao, 15, 2);
  expect(help.report).toEqual({ steer: 0, throttleCut: 0, brakeCut: 0 });
});

test('ré: segurar o freio parado anda para trás, e acelerar volta a andar para a frente', () => {
  const back = play([[4, { brake: 1 }]], ASSIST_PRESETS.iniciante);
  expect(back.s.forwardSpeed).toBeLessThan(-5);
  const fwd = play(
    [
      [2, { brake: 1 }],
      [4, { throttle: 1 }],
    ],
    ASSIST_PRESETS.iniciante,
  );
  expect(fwd.s.forwardSpeed).toBeGreaterThan(5);
});

test('ABS evita travar as rodas; sem ele, elas travam', () => {
  const locked = (cfg: AssistConfig): boolean => {
    const { s } = play([[0.8, { brake: 1 }]], cfg, 25, 4);
    return s.wheels.some((w) => Math.abs(w.omega) < 1);
  };
  expect(locked(ASSIST_PRESETS.iniciante)).toBe(false);
  expect(locked(ASSIST_PRESETS.simulacao)).toBe(true);
});
