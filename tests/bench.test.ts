import { beforeAll, expect, test } from 'vitest';
import { Benchmark, FpsMeter } from '../src/app/benchmark';
import { ASSIST_PRESETS, createSnapshot, neutralControls } from '../src/contracts';
import { RouteLine } from '../src/modes';
import { DriverAssist, DT } from '../src/sim';
import { FAROL } from '../src/world/farol';
import { initPhysics, makeSim, setupWith } from './helpers/drive';

beforeAll(initPhysics);

test.each(['seco', 'molhado'] as const)('o medidor dirige um minuto no Farol %s sem bater', (weather) => {
  const sim = makeSim({}, 0, 1, FAROL, weather);
  const bench = new Benchmark(0);
  const route = new RouteLine(FAROL.route!);
  const help = new DriverAssist();
  const car = createSnapshot();
  const raw = neutralControls();
  help.reset(1);
  sim.read(car);
  route.locate(car.position.x, car.position.z);
  let travelled = 0;
  for (let i = 0; i < 60 * 240; i++) {
    bench.follow(raw, car, route);
    sim.step(help.update(raw, car, setupWith(), ASSIST_PRESETS.iniciante, DT));
    sim.read(car);
    travelled += car.speed * DT;
  }
  expect(car.body.hits).toBe(0);
  expect(travelled).toBeGreaterThan(350);
});

test('o contador de FPS olha só os últimos 5 segundos e acusa o quadro lento', () => {
  const m = new FpsMeter();
  let text = '';
  const run = (ms: number, frames: number): void => {
    for (let i = 0; i < frames; i++) text = m.frame(ms) ?? text;
  };
  expect(m.frame(16)).toBeNull();
  run(1000 / 60, 400);
  expect(text).toBe('60 FPS ↓60');
  run(100, 3);
  run(1000 / 60, 60);
  expect(text).toMatch(/^5\d FPS ↓1\d$/);
  run(1000 / 60, 400);
  expect(text).toBe('60 FPS ↓60');
});
