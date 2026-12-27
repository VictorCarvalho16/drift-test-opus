import { beforeAll, describe, expect, test } from 'vitest';
import {
  BASE_SETUP,
  createSnapshot,
  CV_TO_W,
  neutralInput,
  radToDeg,
  type CarSnapshot,
  type DriverInput,
  type TurboSize,
} from '../src/contracts';
import { createFrame, Recorder } from '../src/modes/recorder';
import { TurboCheck, TurboDemo } from '../src/modes/lessons/turbo';
import { CAR, TURBOS } from '../src/sim/spec';
import { TURBO_CURVES } from '../src/ui/setup-info';
import { initPhysics, makeSim } from './helpers/drive';
import { script } from './helpers/record';
import { attend } from './helpers/school';

beforeAll(initPhysics);
const SIZES: readonly TurboSize[] = [0, 1, 2];

/** Comando em função do tempo; devolve um valor do carro por passo de 1/240 s. */
function run(
  turbo: TurboSize,
  seconds: number,
  keys: (t: number) => Partial<DriverInput>,
  get: (s: CarSnapshot) => number,
  { speed = 70 / 3.6, gear = 3 } = {},
): number[] {
  const sim = makeSim({ turbo }, speed, gear);
  const s = createSnapshot();
  const out: number[] = [];
  for (let i = 0; i < seconds * 240; i++) {
    sim.step({ ...neutralInput(), gear, ...keys(i / 240) });
    sim.read(s);
    out.push(get(s));
  }
  sim.dispose();
  return out;
}

describe('turbo na física', () => {
  test('de fábrica é o original, com a força toda na hora', () => {
    expect(BASE_SETUP.turbo).toBe(0);
    expect(TURBOS[0].base).toBe(1);
  });
  test('quanto maior, mais tempo para encher depois de pisar', () => {
    // 3ª com a embreagem aberta não serve: o giro precisa seguir a roda
    const time = SIZES.slice(1).map((turbo) => {
      const b = run(
        turbo,
        6,
        (t) => ({ throttle: t < 1 ? 0 : 1 }),
        (s) => s.boost,
      );
      expect(b[239]).toBeLessThan(0.02);
      return b.findIndex((x) => x > 0.6) / 240 - 1;
    });
    console.log('de vazio a 60% em 3ª a 70 km/h (s)', time);
    expect(time[0]).toBeGreaterThan(0.1);
    expect(time[1]).toBeGreaterThan(2 * time[0]);
  });
  test('a potência máxima é a mesma nos três', () => {
    const top = SIZES.map((turbo) =>
      Math.max(
        ...run(
          turbo,
          14,
          () => ({ throttle: 1 }),
          (s) => s.wheelPower / CV_TO_W,
        ),
      ),
    );
    console.log('potência máxima na roda (cv)', top);
    for (const p of top) expect(Math.abs(p / top[0] - 1)).toBeLessThan(0.02);
  });
  test('soltar o pedal esvazia, e a força demora a voltar', () => {
    const lift = (t: number): Partial<DriverInput> => ({ throttle: t > 5 && t < 5.6 ? 0 : 1 });
    const [quick, , slow] = SIZES.map((turbo) => run(turbo, 6, lift, (s) => s.wheelPower));
    const boost = run(2, 6, lift, (s) => s.boost);
    const at = (x: number[], t: number): number => x[Math.round(t * 240)];
    expect(at(boost, 4.99)).toBeGreaterThan(0.9);
    expect(at(boost, 5.59)).toBeLessThan(0.3);
    // 0,1 s depois de pisar de novo
    expect(at(quick, 5.7) / at(quick, 4.99)).toBeGreaterThan(0.85);
    expect(at(slow, 5.7) / at(slow, 4.99)).toBeLessThan(0.8);
  });
  test('toque na embreagem com o pé embaixo mantém o turbo cheio', () => {
    const b = run(
      2,
      6,
      (t) => ({ throttle: 1, clutch: t > 5 && t < 5.2 ? 1 : 0 }),
      (s) => s.boost,
    );
    expect(b[Math.round(5.2 * 240)]).toBeGreaterThan(0.75);
  });
  test('a pressão fica entre 0 e 1 e se repete com a mesma entrada', () => {
    const keys = (t: number): Partial<DriverInput> => ({
      throttle: Math.sin(t * 9) > 0 ? 1 : 0,
      clutch: Math.sin(t * 5) > 0.8 ? 1 : 0,
      steer: Math.sin(t * 2),
    });
    for (const turbo of SIZES) {
      const a = run(turbo, 8, keys, (s) => s.boost);
      expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...a)).toBeLessThanOrEqual(1);
      expect(run(turbo, 8, keys, (s) => s.boost)).toEqual(a);
    }
  });
  test('começa a encher abaixo do corte de giro, e o maior enche mais tarde', () => {
    for (const { from, full } of Object.values(TURBOS)) {
      expect(from).toBeLessThan(full);
      expect(full).toBeLessThan(CAR.powerPeakRpm);
    }
    expect(TURBOS[2].full).toBeGreaterThan(TURBOS[1].full);
  });
});

test('a telemetria grava a pressão, para o replay soar igual', () => {
  const rec = new Recorder(1);
  const f = createFrame();
  f.car.boost = 0.625;
  f.car.wheelPower = 1234;
  rec.push(f);
  const out = createFrame();
  rec.read(0, out);
  expect(out.car).toEqual(f.car);
});

test('o desenho do Laboratório usa os números da física', () => {
  for (const id of SIZES) {
    expect(TURBO_CURVES[id].base).toBe(TURBOS[id].base);
    expect(TURBO_CURVES[id].fill).toBe(TURBOS[id].fill);
  }
});

describe('lição 9', () => {
  test('o critério inteiro, com três drifts, se cumpre dirigindo', () => {
    const { mode } = attend(9, 150, { driver: (m) => new TurboDemo(m['lesson'].check as TurboCheck) });
    expect(mode.view.lesson).toMatchObject({ phase: 'concluida', progress: 1 });
  });
  test('entrar sem acelerar antes mostra o turbo vazio e não conta', () => {
    let entries = 0;
    let last = '';
    // Enche duas vezes e depois só entra de freio de mão, com o pé fora
    const { mode } = attend(9, 60, {
      driver: (m) => {
        const check = m['lesson'].check as TurboCheck;
        const first = new TurboDemo(check);
        const pull = script(60, (t, car) => {
          const at = t % 7;
          if (at < 3) return { throttle: car.speed < 15 ? 1 : 0 };
          return at < 4.2 ? { steer: 1, handbrake: 1 } : at < 5 ? { steer: 1 } : {};
        });
        return { control: (car, out) => (check.sliding ? pull : first).control(car, out) };
      },
      each: (car, m) => {
        const { feedback } = m.view.lesson;
        if (feedback !== last && /saiu de lado com o turbo em/.test(feedback)) {
          entries++;
          expect(Math.abs(radToDeg(car.driftAngle))).toBeGreaterThanOrEqual(20);
          expect(car.boost).toBeLessThan(0.6);
        }
        last = feedback;
      },
    });
    expect(entries).toBeGreaterThan(0);
    expect(mode.view.lesson.phase).toBe('pratica');
    expect(mode.view.lesson.progress).toBeCloseTo(0.4);
  });
});
