import { beforeAll, describe, expect, test } from 'vitest';
import { AbTest, type AbPlace } from '../src/app/ab';
import { Replay } from '../src/app/replay';
import { Session, type SessionPort } from '../src/app/session';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  TELEMETRY_RATE,
  type AssistConfig,
  type Run,
  type SetupParams,
} from '../src/contracts';
import { coach, listLessons, MIN_RUNS } from '../src/modes';
import { CircleDemo } from '../src/modes/lessons/circle';
import { DT } from '../src/sim';
import type { Place } from '../src/ui';
import { FAROL, PATIO } from '../src/world';
import { initPhysics, RAPIER } from './helpers/drive';

beforeAll(initPhysics);

const runs: Run[] = [];
let setup: SetupParams = { ...BASE_SETUP };
let assists: AssistConfig = ASSIST_PRESETS.iniciante;
let practiced = 0;
const port: SessionPort = {
  setup: () => setup,
  assists: () => assists,
  touch: false,
  onRun: (r) => runs.push(r),
  onPractice: () => practiced++,
  onTransition: () => {},
};
const place = (p: Partial<Place> = {}): Place => ({
  mode: 'livre',
  area: PATIO.id,
  weather: 'seco',
  lesson: 0,
  ...p,
});
const open = (p: Partial<Place> = {}): Session => {
  const at = place(p);
  return new Session(RAPIER, at, at.area === FAROL.id ? FAROL : PATIO, port);
};
const circle = (): Session => {
  const s = open({ mode: 'escola', lesson: 3 });
  s.school!.practice();
  return s;
};
const go = (s: Session, seconds: number, keys: () => void = () => {}): void => {
  for (let i = 0; i < seconds / DT; i++) {
    keys();
    s.tick();
  }
};
/** Voltas em drift no círculo do pátio, a partir da largada da lição 3, até juntar `want` passadas. */
function laps(s: Session, want: number): Run[] {
  runs.length = 0;
  s.restart();
  const pilot = new CircleDemo({ done: false }, 90);
  for (let i = 0; i < 90 / DT && runs.length < want; i++) {
    pilot.control(s.cur, s.raw);
    s.tick();
  }
  return runs.slice();
}

describe('sessão', () => {
  test('dirige, grava e volta à largada com tudo zerado', () => {
    const s = open();
    go(s, 3, () => (s.raw.throttle = 1));
    expect(s.cur.speed).toBeGreaterThan(10);
    expect(s.recorder.length).toBe(3 * TELEMETRY_RATE);
    s.restart();
    expect(s.cur.speed).toBeLessThan(0.1);
    expect([s.recorder.length, s.driven, s.raw.throttle]).toEqual([0, 0, 0]);
    s.dispose();
  });
  test('o clima continua depois de voltar à largada', () => {
    const reach = (weather: Place['weather']): number => {
      const s = open({ weather });
      s.restart();
      go(s, 3, () => (s.raw.throttle = 1));
      const { speed } = s.cur;
      s.dispose();
      return speed;
    };
    expect(reach('molhado')).toBeLessThan(reach('seco') * 0.97);
  });
  test('trocar de área e de modo várias vezes', () => {
    for (const p of [
      { area: FAROL.id },
      { area: FAROL.id, weather: 'molhado', mode: 'desafio' },
      { mode: 'desafio' },
      {},
    ] as Partial<Place>[]) {
      const s = open(p);
      go(s, 1, () => (s.raw.throttle = 1));
      expect(s.cur.speed).toBeGreaterThan(2);
      expect(s.mode.view.mode).toBe(p.mode ?? 'livre');
      s.dispose();
    }
  });
});

describe('Escola', () => {
  test.each(listLessons(PATIO, FAROL).map((d) => [d.number, d] as const))(
    'lição %i: a demonstração acaba e a prática começa na largada',
    (number, def) => {
      practiced = 0;
      const s = open({ mode: 'escola', area: def.trackId, lesson: number });
      expect(s.school!.view.lesson.def.number).toBe(number);
      expect(s.showing).toBe(true);
      for (let i = 0; i < 150 / DT && s.showing; i++) {
        s.tick();
        // A demonstração não é uma tentativa do jogador
        if (i % 500 === 0) expect(s.recorder.length).toBe(0);
      }
      expect(practiced).toBe(1);
      expect(s.showing).toBe(false);
      expect(s.cur.speed).toBeLessThan(0.1);
      const spawn = def.spawn ?? s.track.spawn;
      expect(Math.hypot(s.cur.position.x - spawn.x, s.cur.position.z - spawn.z)).toBeLessThan(1);
      expect(s.school!.view.lesson.progress).toBe(0);
      s.dispose();
    },
    60_000,
  );
  test('a demonstração usa o carro da lição, não o do jogador', () => {
    setup = { ...BASE_SETUP, powerCv: 600 };
    const s = open({ mode: 'escola', lesson: 1 });
    expect(s.setup.powerCv).toBe(BASE_SETUP.powerCv);
    s.school!.practice();
    s.restart();
    expect(s.setup.powerCv).toBe(600);
    setup = { ...BASE_SETUP };
    s.dispose();
  });
});

describe('comparação guiada e replay', () => {
  test('três passadas de cada lado, com uma mudança, dão um resultado', () => {
    const s = circle();
    const ab = new AbTest();
    const here = (): AbPlace => ({ track: PATIO, weather: 'seco', setup, assists });
    setup = { ...BASE_SETUP };
    assists = ASSIST_PRESETS.iniciante;
    expect(ab.view(here()).step).toBe('inicio');
    ab.start(here());
    const a = laps(s, MIN_RUNS);
    a.slice(0, 2).forEach((r) => expect(ab.add(r, here())).toMatch(/Lado A: passada \d de 3/));
    expect(ab.view(here())).toMatchObject({ step: 'a', a: { count: 2 }, b: { count: 0 }, result: null });
    // Mudar cedo demais trava com o motivo, e voltar destrava
    setup = { ...BASE_SETUP, powerCv: 300 };
    expect(ab.view(here()).blocked).toMatch(/antes de o lado A/);
    setup = { ...BASE_SETUP };
    expect(ab.view(here()).blocked).toBe('');
    expect(ab.add(a[2], here())).toMatch(/Lado A pronto/);
    expect(ab.view(here()).step).toBe('mudar');

    setup = { ...BASE_SETUP, compoundRear: 1 };
    expect(ab.view(here()).step).toBe('b');
    const b = laps(s, MIN_RUNS);
    ab.add(b[0], here());
    const early = ab.view(here()).result!;
    expect(early.ready).toBe(false);
    expect(early.missing).toBeTruthy();
    // Uma volta com o carro de uma lição não mexe em nada
    const lesson: AbPlace = { ...here(), setup: { ...BASE_SETUP, powerCv: 400 }, lesson: true };
    expect(ab.add({ ...b[1], setup: lesson.setup }, lesson)).toBe('');
    expect(ab.view(lesson)).toMatchObject({
      b: { count: 1 },
      blocked: expect.stringContaining('lição') as string,
    });
    ab.add(b[1], here());
    ab.add(b[2], here());
    const view = ab.view(here());
    expect(view.step).toBe('pronto');
    expect(view.result).toMatchObject({ ready: true });
    expect(view.result!.rows.length).toBeGreaterThan(5);

    // Outras ajudas: a passada não conta e o motivo aparece
    assists = ASSIST_PRESETS.intermediario;
    expect(ab.add({ ...b[0], assists }, here())).toMatch(/fora da comparação.*ajudas/);
    expect(ab.view(here()).b.count).toBe(3);
    assists = ASSIST_PRESETS.iniciante;

    // Fantasma do lado A no replay do lado B
    const restored = new AbTest();
    const snapshot = structuredClone(ab.snapshot()!);
    restored.restore({ ...snapshot, version: 0 }, { [PATIO.id]: PATIO });
    expect(restored.active).toBe(false);
    expect(restored.warning).toMatch(/antiga/);
    const resumed = new AbTest();
    resumed.restore(snapshot, { [PATIO.id]: PATIO });
    expect(resumed.view(here())).toEqual(view);
    const { main, ghost } = resumed.pair!;
    const r = new Replay({ log: main.log, setup }, { log: ghost.log, setup }, PATIO);
    r.align = 'lugar';
    const angle = (p: { x: number; z: number }): number => Math.atan2(p.z - 12, p.x - 55);
    for (const t of [1, 3, 5]) {
      r.seek(t);
      const gap = angle(r.a.position) - angle(r.ghost!.position);
      // Mesmo lugar do trecho: menos de 5 graus no círculo
      expect(Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap)))).toBeLessThan(0.09);
    }
    setup = { ...BASE_SETUP };
    s.dispose();
  }, 60_000);

  test('replay: anda, para no fim, volta ao começo e casa com o instante do treinador', () => {
    const s = circle();
    laps(s, 2);
    const log = s.recorder.copy();
    const r = new Replay({ log, setup }, null, PATIO);
    expect(r.seconds).toBeGreaterThan(15);
    expect(r.seconds).toBeLessThanOrEqual(30);
    const [m] = coach(log, setup);
    expect(m.time - r.start).toBeGreaterThanOrEqual(0);
    expect(m.time - r.start).toBeLessThanOrEqual(r.seconds + 0.02);
    r.seek(2);
    expect(r.a.time - r.start).toBeCloseTo(2, 1);
    r.play(true);
    r.advance(0.51);
    expect(r.time).toBeCloseTo(2.51);
    expect(r.b.time).toBeGreaterThan(r.a.time);
    r.seek(1e9);
    expect(r.advance(0.1)).toBe(false);
    expect(r.playing).toBe(false);
    r.play(true);
    expect(r.time).toBe(0);
    for (const x of r.series)
      for (const l of x.lines) expect([...l.data].every(Number.isFinite), x.label).toBe(true);
    s.dispose();
  }, 60_000);
});
