import { beforeAll, describe, expect, test } from 'vitest';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  radToDeg,
  type DemoDriver,
  type Run,
  type SetupParams,
} from '../src/contracts';
import { compareRuns, createMode, DEMO_ASSISTS, RouteLine, RunTracker, ScoreKeeper } from '../src/modes';
import { BAD_SETUP } from '../src/modes/lessons/lab';
import { inZone, lanesOf, linkedCorners, zonesOf } from '../src/modes/route';
import { SETUP_PRESETS } from '../src/sim';
import { FAROL } from '../src/world/farol';
import { PATIO } from '../src/world/patio';
import { initPhysics } from './helpers/drive';
import { GripDriver, LapDriver, SlideDriver, WetCircle } from './helpers/lap';
import { drive, Rig, script } from './helpers/record';
import { attend } from './helpers/school';

beforeAll(initPhysics);
const lesson7 = () =>
  createMode('escola', {
    track: FAROL,
    lesson: 7,
    context: () => ({ setup: BASE_SETUP, assists: DEMO_ASSISTS, weather: 'seco' }),
  });

describe('faixas pintadas na pista', () => {
  test('quem passa por cima da pintura está na zona; quem passa ao lado, não', () => {
    const zones = zonesOf(FAROL.corners!);
    const lanes = lanesOf(FAROL);
    expect(lanes).toHaveLength(zones.length);
    const route = new RouteLine(FAROL.route!);
    lanes.forEach((lane, k) => {
      let inside = 0;
      for (const p of lane.slice(1, -1))
        for (const f of [0.1, 0.5, 0.9]) {
          route.locate(p.ax + (p.bx - p.ax) * f, p.az + (p.bz - p.az) * f);
          if (inZone(zones[k], route.s, route.offset, route.width)) inside++;
          // Meia faixa para fora, dos dois lados
          for (const out of [-0.5, 1.5]) {
            route.locate(p.ax + (p.bx - p.ax) * out, p.az + (p.bz - p.az) * out);
            expect(inZone(zones[k], route.s, route.offset, route.width)).toBe(false);
          }
        }
      expect(inside / ((lane.length - 2) * 3)).toBeGreaterThan(0.95);
    });
  });
  test('a lição 7 pinta só as curvas dela; o pátio não tem faixa', () => {
    const { corners } = linkedCorners(FAROL)!;
    expect(lanesOf(FAROL, corners)).toHaveLength(corners.length);
    expect(lanesOf(PATIO)).toEqual([]);
  });
});

describe('lição 7 na Volta do Farol Velho', () => {
  test('os 70 m de embalo cabem em reta antes da primeira curva ligada', () => {
    const { from } = linkedCorners(FAROL)!;
    const route = new RouteLine(FAROL.route!);
    const { spawn } = lesson7().view.lesson.def;
    route.locate(spawn.x, spawn.z);
    expect(from - route.s).toBeCloseTo(70, 0);
    for (let s = route.s; s < from; s += 5) expect(Math.abs(route.pose(s).heading)).toBeLessThan(0.01);
  });
  // O tempo parado na largada muda a posição de repouso das molas
  test.each([0, 1, 7, 60, 300])('a demonstração cumpre o critério, parada antes por %i quadros', (idle) => {
    const mode = lesson7();
    const rig = new Rig({ track: FAROL, assist: DEMO_ASSISTS, spawn: mode.view.lesson.def.spawn });
    const wait = script(1e9, () => ({}));
    for (let i = 0; i < idle; i++) rig.tick(wait);
    mode.reset();
    let seconds = 0;
    while (seconds < 40 && rig.tick(mode.demo!)) {
      mode.step(rig.frame);
      seconds += 1 / 60;
    }
    const { progress, feedback, phase } = mode.view.lesson;
    if (idle === 0) console.log(`lição 7: ${seconds.toFixed(1)} s. ${feedback}`);
    expect(rig.car.body.hits).toBe(0);
    expect(progress).toBe(1);
    expect(phase).toBe('demonstracao');
    expect(seconds).toBeLessThan(25);
    rig.dispose();
  });
});

describe('lição 8: a demonstração mostra só o sintoma', () => {
  const show = (setup: Partial<SetupParams>) => {
    const mode = createMode('escola', {
      track: PATIO,
      lesson: 8,
      context: () => ({
        setup: { ...BASE_SETUP, ...BAD_SETUP },
        assists: DEMO_ASSISTS,
        weather: 'seco',
      }),
    });
    const said = new Set<string>();
    let angle = 0;
    const rig = drive(
      mode.demo!,
      { track: PATIO, assist: DEMO_ASSISTS, setup, spawn: mode.view.lesson.def.spawn },
      ({ car, frame }) => {
        mode.step(frame);
        said.add(mode.view.lesson.feedback);
        angle = Math.max(angle, Math.abs(radToDeg(car.driftAngle)));
      },
    );
    return { angle, said: [...said].join(' '), seconds: rig.car.time, hits: rig.car.body.hits, mode };
  };
  test('com as mesmas teclas, o Mal ajustado sai de frente e o Equilibrado derrapa', () => {
    const bad = show(BAD_SETUP);
    const good = show({});
    console.log(
      `lição 8: ${bad.seconds.toFixed(1)} s, ${bad.angle.toFixed(0)}° contra ${good.angle.toFixed(0)}°`,
    );
    expect(bad.seconds).toBeLessThan(15);
    expect(bad.hits).toBe(0);
    expect(bad.angle).toBeLessThan(12);
    expect(good.angle).toBeGreaterThan(30);
    // Não conta qual ajuste causa isso
    expect(bad.said).not.toMatch(/mola|barra|estabilizadora|pneu|ajust/i);
    bad.mode.practice();
    expect(bad.mode.demo).toBeNull();
    expect(bad.mode.quiz).toMatchObject({ index: 0, total: 5 });
  });
});

describe('Desafio na Volta do Farol Velho', () => {
  /** Dirige pontuando até fechar uma volta ou o piloto parar. */
  const challenge = (driver: DemoDriver, o: Parameters<typeof drive>[1] = {}) => {
    const keeper = new ScoreKeeper(FAROL);
    const notes = new Set<string>();
    let top = 1;
    let angle = 0;
    let peak = 0;
    const rig = drive(driver, { track: FAROL, assist: DEMO_ASSISTS, ...o }, ({ car, frame, recorder }) => {
      if (recorder.length === 1) keeper.reset(car);
      keeper.step(frame);
      if (keeper.view.note) notes.add(keeper.view.note);
      top = Math.max(top, keeper.view.multiplier);
      angle = Math.max(angle, Math.abs(radToDeg(car.driftAngle)));
      peak = Math.max(peak, keeper.view.total + keeper.view.combo);
      return keeper.lastLap === 0 && car.time < 120;
    });
    return { keeper, rig, top, angle, peak, notes: [...notes].join(' | ') };
  };
  test('uma volta completa fecha, pontua e vira recorde', () => {
    const pilot = new LapDriver(900, 355);
    const { keeper, rig, top, notes } = challenge(pilot, { spawn: pilot.spawn });
    console.log(
      `volta de referência: ${keeper.lastLap.toFixed(0)} pontos em ${rig.car.time.toFixed(0)} s, combo ${top}`,
    );
    expect(rig.car.body.hits).toBe(0);
    expect(notes).toMatch(/Volta completa/);
    expect(keeper.lastLap).toBeGreaterThan(2000);
    expect(keeper.view.best).toBe(keeper.lastLap);
    expect(keeper.view.total).toBe(0);
  });
  test('uma volta na aderência fecha com zero', () => {
    const { keeper, notes } = challenge(new GripDriver(900));
    expect(notes).toBe('Volta completa: 0 pontos.');
    expect(keeper.view.best).toBe(0);
  });
  test('derrapar voltando pela pista não pontua', () => {
    const at = new RouteLine(FAROL.route!).pose(105);
    const slide = script(3.2, (t) => ({
      throttle: t < 1.2 || t > 1.6 ? 1 : 0,
      steer: t > 1.2 ? 1 : 0,
      handbrake: t > 1.2 && t < 1.6 ? 1 : 0,
    }));
    const back = challenge(slide, { spawn: { x: at.x, z: at.z, heading: at.heading + Math.PI }, speed: 8 });
    expect(back.angle).toBeGreaterThan(20);
    expect(back.peak).toBe(0);
    expect(back.notes).toMatch(/Voltar pela pista/);
    // As mesmas teclas no sentido certo pontuam
    const from = new RouteLine(FAROL.route!).pose(20);
    const ahead = challenge(slide, { spawn: { x: from.x, z: from.z, heading: from.heading }, speed: 8 });
    expect(ahead.peak).toBeGreaterThan(10);
  });
  test('pular um pedaço da pista tira o bônus, e a volta não vale recorde', () => {
    // Os muros não deixam cortar dirigindo: o salto é feito recolocando o carro adiante
    const keeper = new ScoreKeeper(FAROL);
    const notes = new Set<string>();
    const run = (rig: Rig, driver: DemoDriver, until: () => boolean): void => {
      for (let i = 0; i < 60 * 90 && !until() && rig.tick(driver); i++) {
        keeper.step(rig.frame);
        if (keeper.view.note) notes.add(keeper.view.note);
      }
    };
    const pilot = new LapDriver(900, 355);
    const first = new Rig({ track: FAROL, assist: DEMO_ASSISTS, spawn: pilot.spawn });
    keeper.reset(first.car);
    run(first, pilot, () => keeper.view.combo > 500);
    first.dispose();
    const kept = keeper.view.combo;
    const at = new RouteLine(FAROL.route!).pose(480);
    const second = new Rig({ track: FAROL, assist: DEMO_ASSISTS, spawn: at, speed: 10 });
    run(second, new GripDriver(900), () => keeper.lastLap > 0);
    second.dispose();
    expect([...notes].join(' | ')).toMatch(/Cortou caminho.*Volta com corte/);
    expect(keeper.lastLap).toBeGreaterThan(0);
    expect(keeper.lastLap).toBeLessThan(kept);
    expect(keeper.view.best).toBe(0);
  });
  test('uma batida no meio do combo tira o bônus', () => {
    // Segura o drift até depois da saída da última curva ligada: o muro está logo ali
    const pilot = new LapDriver(60, 372);
    const { keeper, rig, notes, peak, top } = challenge(pilot, { spawn: pilot.spawn });
    expect(rig.car.body.hits).toBeGreaterThan(0);
    expect(top).toBeGreaterThan(2);
    expect(notes).toMatch(/Bateu/);
    expect(keeper.view.total + keeper.view.combo).toBeLessThan(peak * 0.6);
    expect(keeper.view.total).toBeGreaterThan(0);
  });
  test('uma rodada termina o combo', () => {
    const at = new RouteLine(FAROL.route!).pose(20);
    const spin = script(4, (t) => ({ steer: 1, handbrake: t < 0.7 ? 1 : 0, throttle: t < 0.7 ? 0 : 1 }));
    const { keeper, angle, notes } = challenge(spin, {
      spawn: { x: at.x, z: at.z, heading: at.heading },
      speed: 14,
      assist: ASSIST_PRESETS.simulacao,
    });
    expect(angle).toBeGreaterThan(90);
    expect(notes).toMatch(/Rodou/);
    expect(keeper.view).toMatchObject({ combo: 0, multiplier: 1 });
  });
});

describe('comparação no trecho ligado, com a física real', () => {
  /** Uma passada por tentativa, cada uma um pouco diferente, como as de uma pessoa. */
  const passes = (change: Partial<SetupParams>, tries: number[]): Run[] =>
    tries.map((i) => {
      const setup = { ...BASE_SETUP, ...change };
      const tracker = new RunTracker(FAROL, () => ({ setup, assists: DEMO_ASSISTS, weather: 'seco' }));
      const { spawn } = lesson7().view.lesson.def;
      let run: Run | null = null;
      drive(
        new SlideDriver(400, 4 + (i % 3) * 0.4, 7 + (i % 2) * 0.5),
        { track: FAROL, assist: DEMO_ASSISTS, setup: change, spawn: { ...spawn, x: spawn.x + i * 0.05 } },
        ({ frame }) => {
          run = tracker.step(frame);
          return !run;
        },
      );
      expect(run).not.toBeNull();
      return run!;
    });
  test('distingue Equilibrado de Mal ajustado e dá igual entre dois Equilibrados', () => {
    const a = passes({}, [0, 1, 2]);
    const same = compareRuns(a, passes({}, [3, 4, 5]), FAROL);
    expect(same).toMatchObject({ ready: true, changed: [] });
    expect(same.rows.filter((r) => r.better !== 'igual')).toEqual([]);
    expect(same.summary).toMatch(/são iguais/);

    const c = compareRuns(a, passes(BAD_SETUP, [0, 1, 2]), FAROL);
    console.log(c.summary);
    expect(c.ready).toBe(true);
    expect([...c.changed].sort()).toEqual(['arbFront', 'arbRear', 'springFront', 'springRear']);
    for (const id of ['driftSeconds', 'points'])
      expect(c.rows.find((r) => r.id === id)).toMatchObject({ better: 'a' });
    expect(c.summary).toMatch(/Mudaram 4 ajustes/);
  });
});

describe('piso molhado', () => {
  const rain = SETUP_PRESETS.find((p) => p.id === 'molhado')!.params;
  test.each<[string, Partial<SetupParams>]>([
    ['Equilibrado', {}],
    ['Piso molhado', rain],
  ])('as lições 1, 2 e 4 passam com a própria demonstração, e a 3 mais devagar (%s)', (_n, setup) => {
    const wet = { weather: 'molhado', setup, assist: DEMO_ASSISTS } as const;
    for (const n of [1, 2, 4]) expect(attend(n, 90, wet).mode.view.lesson.progress).toBe(1);
    const { lesson } = attend(3, 60, { ...wet, driver: new WetCircle() }).mode.view;
    expect(lesson).toMatchObject({ phase: 'concluida', progress: 1 });
  });
  test('o drift no molhado pontua, e menos que no seco', () => {
    const total = (driver: DemoDriver, weather: 'seco' | 'molhado'): number => {
      const keeper = new ScoreKeeper(PATIO);
      const { spawn } = createMode('escola', {
        track: PATIO,
        lesson: 3,
        context: () => ({ setup: BASE_SETUP, assists: DEMO_ASSISTS, weather }),
      }).view.lesson.def;
      drive(driver, { track: PATIO, assist: DEMO_ASSISTS, weather, spawn }, ({ car, frame, recorder }) => {
        if (recorder.length === 1) keeper.reset(car);
        keeper.step(frame);
        return car.time < 20;
      });
      return keeper.view.total + keeper.view.combo;
    };
    const dry = total(attendDemo(), 'seco');
    const wet = total(new WetCircle(), 'molhado');
    console.log(`20 s no círculo: ${dry.toFixed(0)} pontos no seco, ${wet.toFixed(0)} no molhado`);
    expect(wet).toBeGreaterThan(100);
    expect(wet).toBeLessThan(dry);
  });
});
/** O piloto da demonstração da lição 3, sem parar quando ela termina. */
const attendDemo = (): DemoDriver => new WetCircle(16, 12.6, 36.5, 14);
