import { beforeAll, describe, expect, test } from 'vitest';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  createSnapshot,
  neutralControls,
  radToDeg,
  type AssistConfig,
  type RawControls,
} from '../src/contracts';
import { DriverAssist, DT } from '../src/sim';
import { alignGain } from '../src/sim/spec';
import { measureRun } from '../src/modes';
import { flat, initPhysics, keyboardPilot, makeSim, setupWith } from './helpers/drive';
import { driftCircle } from './helpers/maneuvers';
import { drive, script } from './helpers/record';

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

test('ajuste base conduz como na Fase 1, que o dono aprovou (diferença de até 5%)', () => {
  // Medido no commit 3fcc125 com este mesmo piloto: ângulo (°), velocidade (m/s), acelerador, potência (cv), raio (m)
  const phase1 = [
    { lag: 0.1, mean: 29.09, speed: 18.27, throttle: 0.7542, powerCv: 164.7, radius: 37.71 },
    { lag: 0.15, mean: 29.56, speed: 19.27, throttle: 0.7627, powerCv: 176.3, radius: 41.72 },
    { lag: 0.25, mean: 30.51, speed: 20.02, throttle: 0.7779, powerCv: 186.5, radius: 44.78 },
  ];
  for (const { lag, ...before } of phase1) {
    const now = keyboardPilot({ lag });
    for (const [id, x] of Object.entries(before))
      expect(Math.abs(now[id as keyof typeof before] / x - 1), `${id}, reação ${lag} s`).toBeLessThan(0.05);
  }
});

describe('piso molhado', () => {
  test.each([
    [0.1, 1],
    [0.15, 1],
    [0.15, -1],
  ] as const)('Iniciante segura o drift: reação de %f s, lado %i', (lag, side) => {
    const dry = keyboardPilot({ lag, side });
    const wet = keyboardPilot({ lag, side, weather: 'molhado' });
    console.log(
      `seco ${dry.speed.toFixed(1)} m/s ${dry.powerCv.toFixed(0)} cv, molhado ${wet.speed.toFixed(1)} m/s ${wet.powerCv.toFixed(0)} cv ${wet.mean.toFixed(1)}°`,
    );
    expect(wet.spun).toBe(false);
    expect(wet.holdSeconds).toBeGreaterThan(10);
    expect(wet.inBand).toBeGreaterThan(0.95);
    expect(wet.recoveredIn).not.toBeNull();
    expect(wet.speed).toBeLessThan(0.9 * dry.speed);
    expect(wet.powerCv).toBeLessThan(0.6 * dry.powerCv);
  });
  test('reação lenta (0,25 s) não roda o carro', () => {
    const r = keyboardPilot({ lag: 0.25, weather: 'molhado' });
    expect(r.spun).toBe(false);
    expect(r.inBand).toBeGreaterThan(0.85);
  });
  test('mesmo círculo e mesmo ângulo pedem menos velocidade e menos potência', () => {
    const dry = driftCircle();
    const wet = driftCircle({ weather: 'molhado' });
    expect(wet.held && dry.held).toBe(true);
    expect(wet.speed).toBeLessThan(0.85 * dry.speed);
    expect(wet.powerCv).toBeLessThan(0.5 * dry.powerCv);
  });
});

test('autoalinhamento segue o cáster e, com o ajuste base, é igual ao da Fase 1', () => {
  expect(alignGain(BASE_SETUP.casterDeg)).toBe(1);
  expect(alignGain(3)).toBeLessThan(0.75);
  expect(alignGain(12)).toBeGreaterThan(1.4);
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

test.each([
  ['iniciante', false],
  ['intermediario', false],
  ['simulacao', true],
] as const)(
  'freio apertado com o carro atravessado, no nível %s: não engata a ré andando',
  (level, spins) => {
    let real = 0;
    let reverseAt = 0;
    const keys = (t: number): Partial<RawControls> =>
      t < 0.2 ? { throttle: 1 } : t < 1.3 ? { steer: 1, handbrake: 1 } : { steer: 1, brake: 1 };
    // Câmbio automático em todos os níveis: era ele que engatava a ré e escondia a rodada
    const rig = drive(
      script(5, keys),
      { assist: { ...ASSIST_PRESETS[level], autoGear: true }, speed: 14, gear: 2 },
      ({ car }) => {
        if (car.gear < 0) reverseAt ||= car.speed;
        else if (car.speed > 2) {
          // Ângulo entre a frente e a trajetória, sem usar o que o jogo informa
          const d = car.heading - Math.atan2(car.velocity.x, car.velocity.z);
          real = Math.max(real, Math.abs(radToDeg(Math.atan2(Math.sin(d), Math.cos(d)))));
        }
      },
    );
    expect(reverseAt).toBeLessThan(1.3);
    expect(real > 100).toBe(spins);
    expect(measureRun(rig.recorder.copy(), flat).spins).toBe(spins ? 1 : 0);
  },
);

test('ABS evita travar as rodas; sem ele, elas travam', () => {
  const locked = (cfg: AssistConfig): boolean => {
    const { s } = play([[0.8, { brake: 1 }]], cfg, 25, 4);
    return s.wheels.some((w) => Math.abs(w.omega) < 1);
  };
  expect(locked(ASSIST_PRESETS.iniciante)).toBe(false);
  expect(locked(ASSIST_PRESETS.simulacao)).toBe(true);
});
