import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, createSnapshot, neutralControls, type Weather } from '../src/contracts';
import { DriverAssist, DT } from '../src/sim';
import { flat, initPhysics, makeSim, setupWith } from './helpers/drive';

beforeAll(initPhysics);

/** 7 s de acelerador cheio, com um toque no volante e uma correção contrária. Devolve as trocas. */
function shifts(
  level: keyof typeof ASSIST_PRESETS,
  weather: Weather,
  speed: number,
  at: number,
  hold: number,
  back: number,
): { time: number; gear: number }[] {
  const sim = makeSim({}, speed, 1, flat, weather);
  const help = new DriverAssist();
  const s = createSnapshot();
  help.reset(1);
  sim.read(s);
  const out: { time: number; gear: number }[] = [];
  let gear = 1;
  for (let i = 0; i < 7 * 240; i++) {
    const t = i * DT;
    const steer = t >= at && t < at + hold ? 1 : t >= at + hold && t < at + hold + back ? -1 : 0;
    const input = help.update(
      { ...neutralControls(), throttle: 1, steer },
      s,
      setupWith(),
      ASSIST_PRESETS[level],
      DT,
    );
    if (input.gear !== gear) out.push({ time: t, gear: (gear = input.gear) });
    sim.step(input);
    sim.read(s);
  }
  return out;
}

/** 1ª→2ª→1ª→2ª em menos de 3 s. */
const hunting = (log: { time: number; gear: number }[]): boolean =>
  log.some((a, i) => {
    const [b, c] = [log[i + 1], log[i + 2]];
    return a.gear === 2 && b?.gear === 1 && c?.gear === 2 && c.time - a.time < 3;
  });

describe('a marcha automática não vai e volta (PJ-01)', () => {
  test.each([
    ['iniciante', 'seco'],
    ['iniciante', 'molhado'],
    ['intermediario', 'seco'],
    ['intermediario', 'molhado'],
  ] as const)('%s no %s', (level, weather) => {
    let bad = 0;
    for (const speed of [0, 4])
      for (const at of [0.3, 0.8, 1.4, 2])
        for (const hold of [0.3, 0.6, 1])
          for (const back of [0, 0.3, 0.6]) if (hunting(shifts(level, weather, speed, at, hold, back))) bad++;
    expect(bad).toBe(0);
  });
});

describe('a redução continua ao perder velocidade', () => {
  test.each(['seco', 'molhado'] as const)('%s: freando ou só soltando o acelerador', (weather) => {
    for (const brake of [0, 1]) {
      const sim = makeSim({}, 0, 1, flat, weather);
      const help = new DriverAssist();
      const s = createSnapshot();
      help.reset(1);
      sim.read(s);
      let top = 1;
      let gear = 1;
      for (let i = 0; i < 60 * 240 && !(top > 1 && gear === 1); i++) {
        const off = i >= 7 * 240;
        const input = help.update(
          { ...neutralControls(), throttle: off ? 0 : 1, brake: off ? brake : 0 },
          s,
          setupWith(),
          ASSIST_PRESETS.intermediario,
          DT,
        );
        gear = input.gear;
        top = Math.max(top, gear);
        sim.step(input);
        sim.read(s);
      }
      expect(top).toBeGreaterThan(1);
      expect(gear).toBe(1);
    }
  });
});
