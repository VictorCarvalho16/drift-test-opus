import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, BASE_SETUP, type Run, type SetupParams } from '../src/contracts';
import { compareRuns, MIN_RUNS, RouteLine, RunTracker, sectionFor, type RunContext } from '../src/modes';
import { alignRun, CURVE_POINTS, measureRun } from '../src/modes/compare';
import { CircleDemo } from '../src/modes/lessons/circle';
import { PATIO } from '../src/world/patio';
import { Ghost, LOOP } from './helpers/circuit';
import { initPhysics } from './helpers/drive';
import { drive } from './helpers/record';

const context = (p: Partial<SetupParams> = {}): RunContext => ({
  setup: { ...BASE_SETUP, ...p },
  assists: ASSIST_PRESETS.iniciante,
  weather: 'seco',
});

/** Voltas seguidas no círculo do pátio, com a física real. */
function laps(p: Partial<SetupParams>, want: number, seconds = 60): Run[] {
  const runs: Run[] = [];
  let tracker: RunTracker | null = null;
  drive(
    new CircleDemo({ done: false }, seconds),
    { track: PATIO, setup: p, spawn: { x: 40, z: -62, heading: 0 } },
    (rig) => {
      tracker ??= new RunTracker(PATIO, () => context(p));
      const run = tracker.step(rig.frame);
      if (run) runs.push(run);
      return runs.length < want;
    },
  );
  return runs;
}

const route = new RouteLine(LOOP.route!);
/** Passada sintética pelas curvas ligadas do circuito de teste. */
function pass(speed: number, angle = 30, ctx: () => RunContext = context): Run {
  const tracker = new RunTracker(LOOP, ctx);
  const ghost = new Ghost(route, 130);
  for (let i = 0; i < 60 * 40; i++) {
    const run = tracker.step(ghost.step({ speed, angle: (s) => angle + 5 * Math.sin(s / 8) }));
    if (run) return run;
  }
  throw new Error('A passada não terminou');
}

describe('trecho medido', () => {
  beforeAll(initPhysics);
  test('no pátio é uma volta no círculo, medida com a física real', () => {
    const runs = laps({}, 3);
    expect(runs).toHaveLength(3);
    for (const r of runs) {
      expect(r.metrics.seconds).toBeGreaterThan(6);
      expect(r.metrics.seconds).toBeLessThan(12);
      expect(r.log.length).toBeCloseTo(r.metrics.seconds * 60, -1);
      expect(r.metrics.meanAngleDeg).toBeGreaterThan(20);
      expect(r.metrics.spins + r.metrics.hits).toBe(0);
      expect(r.metrics.assistCut).toBeGreaterThan(0.1);
    }
  });
  test('no circuito, começa 20 m antes da primeira curva ligada e termina 10 m depois da última', () => {
    const run = pass(15);
    // Curvas 2, 3 e 4: de 180 a 310 m, mais 30 m
    expect(run.metrics.seconds).toBeCloseTo(160 / 15, 0);
    expect(sectionFor(LOOP)!.name).toBe('Curvas ligadas');
  });
  test('mudar o ajuste no meio descarta a passada', () => {
    let power = 270;
    const tracker = new RunTracker(LOOP, () => context({ powerCv: power }));
    const ghost = new Ghost(route, 130);
    let runs = 0;
    for (let i = 0; i < 60 * 20; i++) {
      if (i === 400) power = 300;
      if (tracker.step(ghost.step({ speed: 15 }))) runs++;
    }
    expect(runs).toBe(0);
  });
  test('trocar as ajudas e voltar às originais invalida só a passada em curso', () => {
    const current = context();
    const tracker = new RunTracker(LOOP, () => current);
    const ghost = new Ghost(route, 130);
    const finishes: number[] = [];
    for (let i = 0; i < 3600; i++) {
      current.assists = i >= 200 && i < 600 ? ASSIST_PRESETS.simulacao : ASSIST_PRESETS.iniciante;
      if (tracker.step(ghost.step({ speed: 15 }))) finishes.push(i);
    }
    expect(finishes).toHaveLength(1);
    expect(finishes[0]).toBeGreaterThan(2000);
  });
  test('a mesma posição na pista fica no mesmo ponto da curva, qualquer que seja a velocidade', () => {
    const slow = pass(10);
    const fast = pass(20);
    expect(slow.log.length).toBeGreaterThan(1.9 * fast.log.length);
    const [a] = alignRun(slow.log, LOOP);
    const [b] = alignRun(fast.log, LOOP);
    expect(a).toHaveLength(CURVE_POINTS);
    for (let i = 0; i < CURVE_POINTS; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(0.6);
    expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(9);
  });
  test('mede ângulo, tempo e velocidade certos', () => {
    const m = measureRun(pass(15).log, LOOP);
    expect(m.meanAngleDeg).toBeCloseTo(30, 0);
    expect(m.angleSpreadDeg).toBeCloseTo(5 / Math.SQRT2, 0);
    expect(m.meanSpeedKmh).toBeCloseTo(54, 0);
    expect(m.driftSeconds).toBeCloseTo(m.seconds, 0);
    expect(m.points).toBeGreaterThan(1000);
  });
});

describe('conclusão', () => {
  const a = [15, 15.1, 15.2].map((v) => pass(v));
  const faster = [18, 18.1, 18.2].map((v) => pass(v, 30, () => context({ powerCv: 350 })));

  test(`só com ${MIN_RUNS} passadas de cada lado`, () => {
    const c = compareRuns(a, faster.slice(0, 2), LOOP);
    expect(c.ready).toBe(false);
    expect(c.missing).toBe('Faltam passadas. B: 2 de 3 passadas.');
    expect(c.rows.every((r) => r.better === 'igual')).toBe(true);
    expect(compareRuns([], [], LOOP).ready).toBe(false);
  });
  test('diferença maior que a variação aparece, com os números; menor que ela é igual', () => {
    const c = compareRuns(a, faster, LOOP);
    expect(c.ready).toBe(true);
    expect(c.changed).toEqual(['powerCv']);
    expect(c.rows.find((r) => r.id === 'meanSpeedKmh')).toMatchObject({ better: 'b' });
    expect(c.rows.find((r) => r.id === 'meanAngleDeg')!.better).toBe('igual');
    expect(c.rows.find((r) => r.id === 'spins')!.better).toBe('igual');
    expect(c.summary).toMatch(/10,6 s → 8,9 s/);
    expect(c.summary).toMatch(/potência/);
    expect(c.curves[0].a).toHaveLength(CURVE_POINTS);

    const noisy = [13, 15, 18.5].map((v) => pass(v, 30, () => context({ powerCv: 350 })));
    const same = compareRuns(a, noisy, LOOP);
    expect(same.ready).toBe(true);
    expect(same.rows.find((r) => r.id === 'meanSpeedKmh')!.better).toBe('igual');
    expect(same.summary).toMatch(/Nenhuma diferença passou da variação/);
  });
  test('com dois ajustes mudados, não aponta a causa', () => {
    const two = [18, 18.1, 18.2].map((v) => pass(v, 30, () => context({ powerCv: 350, massKg: 1100 })));
    expect(compareRuns(a, two, LOOP).summary).toMatch(/Mudaram 2 ajustes.*não dá para saber/);
  });
  test('ajudas, clima, área ou ajuste diferente no mesmo lado impedem a conclusão', () => {
    const help = faster.map((r) => ({ ...r, assists: ASSIST_PRESETS.simulacao }));
    expect(compareRuns(a, help, LOOP).missing).toMatch(/ajudas/);
    const wet = faster.map((r) => ({ ...r, weather: 'molhado' as const }));
    expect(compareRuns(a, wet, LOOP).missing).toMatch(/clima/);
    const other = faster.map((r) => ({ ...r, trackId: 'outra' }));
    expect(compareRuns(a, other, LOOP).missing).toMatch(/áreas/);
    expect(compareRuns(a, [...faster.slice(0, 2), a[0]], LOOP).missing).toMatch(/mesmo lado/);
    for (const b of [help, wet, other]) expect(compareRuns(a, b, LOOP).ready).toBe(false);
  });
  test('o mesmo carro nos dois lados dá igual, com a física real', async () => {
    await initPhysics();
    const runs = laps({}, 6, 80);
    // Voltas alternadas: o piloto muda um pouco ao longo do tempo, e isso não pode parecer diferença do carro
    const [one, two] = [0, 1].map((side) => runs.filter((_, i) => i % 2 === side));
    const c = compareRuns(one, two, PATIO);
    expect(c.ready).toBe(true);
    expect(c.changed).toEqual([]);
    expect(c.rows.filter((r) => r.better !== 'igual').map((r) => r.id)).toEqual([]);
  });
});
