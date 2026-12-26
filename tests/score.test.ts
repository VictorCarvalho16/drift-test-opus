import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, createSnapshot, type TrackDef } from '../src/contracts';
import {
  ChallengeMode,
  cornerGrades,
  createFrame,
  curveAhead,
  Recorder,
  RouteLine,
  SCORE,
  ScoreKeeper,
  transitionsOf,
} from '../src/modes';
import { angleFactor, flowBonus, grade, points } from '../src/modes/score';
import { CircleDemo } from '../src/modes/lessons/circle';
import { PATIO } from '../src/world/patio';
import { Ghost, LOOP } from './helpers/circuit';
import { initPhysics } from './helpers/drive';
import { drive, script } from './helpers/record';

beforeAll(initPhysics);
const route = new RouteLine(LOOP.route!);
const good = { speed: 15, angle: () => 38 };

/** Anda `metres` no circuito com o fantasma, a partir de `start`. */
function lap(track: TrackDef = LOOP, start = 0) {
  const keeper = new ScoreKeeper(track);
  const ghost = new Ghost(route, start);
  keeper.reset(ghost.frame.car);
  const go = (metres: number, plan: Parameters<Ghost['step']>[0] = good): void => {
    for (let i = 0; i < Math.round((metres / Math.abs(plan.speed)) * 60); i++) keeper.step(ghost.step(plan));
  };
  return { keeper, ghost, go, sum: () => keeper.view.total + keeper.view.combo };
}

describe('exemplos calculados de ux.md, 7.5', () => {
  test('iniciante: 60 m a 22° e 11 m/s, L 0,8, combo 1', () => {
    expect(points(22, 11, 0.8, 1, 1, 60)).toBeCloseTo(168.96, 2);
  });
  test('boa: três trechos de 60 m com combos 1,0, 1,5 e 2,0', () => {
    const parts = [1, 1.5, 2].map((c) => points(38, 15, 1, c, 1, 60));
    expect(parts).toEqual([600, 900, 1200]);
    expect(2700 * (1 + flowBonus(0))).toBeCloseTo(3240);
  });
  test('zerinho livre: 503, 251, 126 e 0 por volta', () => {
    const turn = Math.PI * 2 * 12;
    const laps = SCORE.donut.worth.map((g) => points(40, 10, 1, 1, g, turn));
    expect(laps.map(Math.round)).toEqual([503, 251, 126, 0]);
  });
  test('nota do iniciante: 65', () => {
    expect(Math.round(grade(0.8, angleFactor(22), 0.5, 11 / 15))).toBe(65);
  });
  test('no jogo, o combo sobe dentro do trecho: 60 m bons rendem 640, não 600', () => {
    const { go, sum } = lap();
    go(60);
    // 40 m com combo 1 e 20 m com 1,25: 400 + 250
    expect(sum()).toBeGreaterThan(630);
    expect(sum()).toBeLessThan(660);
  });
  test('no jogo, o zerinho rende a mesma soma sem o multiplicador', () => {
    const keeper = new ScoreKeeper(PATIO);
    const f = createFrame();
    const { car } = f;
    for (const w of car.wheels) w.contact = true;
    car.speed = car.forwardSpeed = 10;
    car.driftAngle = (40 * Math.PI) / 180;
    const at = (t: number): void => {
      const a = (10 / 12) * t;
      car.position.x = 12 * Math.sin(a);
      car.position.z = 12 * Math.cos(a);
      car.velocity.x = 10 * Math.cos(a);
      car.velocity.z = -10 * Math.sin(a);
    };
    at(0);
    keeper.reset(car);
    for (let i = 1; i <= 60 * 38; i++) {
      at(i / 60);
      keeper.step(f);
    }
    expect(keeper.view.note).toMatch(/mesmo lado/);
    // A batida tira o multiplicador: sobra 503 + 251 + 126 + 0
    car.body.hits++;
    car.body.hitSpeed = 5;
    keeper.step(f);
    expect(keeper.view.total).toBeGreaterThan(880 * 0.98);
    expect(keeper.view.total).toBeLessThan(880 * 1.02);
  });
});

describe('raspão (PJ-07)', () => {
  test('a passagem limpa rende mais que a apoiada no muro', () => {
    const clean = lap();
    clean.go(120);
    const wall = lap();
    wall.go(60);
    wall.ghost.frame.car.body.scrape = 12;
    wall.go(60);
    expect(wall.keeper.view.note).toMatch(/Raspando/);
    wall.ghost.frame.car.body.scrape = 0;
    expect(wall.sum()).toBeLessThan(clean.sum() * 0.6);
  });
});

describe('circuito', () => {
  test('parado, andando reto e rodando no lugar não pontuam', () => {
    for (const plan of [{ speed: 1e-6 }, { speed: 15 }, { speed: 0.5, angle: () => 60 }]) {
      const { go, sum } = lap();
      go(plan.speed < 1 ? plan.speed * 20 : 300, plan);
      expect(sum()).toBe(0);
    }
  });
  test('voltar pela pista não pontua, e o mesmo metro não paga duas vezes', () => {
    const { go, sum, keeper } = lap(LOOP, 100);
    go(60);
    const once = sum();
    go(40, { ...good, speed: -15 });
    expect(sum()).toBeCloseTo(once, 0);
    expect(keeper.view.note).toMatch(/Voltar/);
    go(38);
    expect(sum()).toBeCloseTo(once, 0);
    go(20);
    expect(sum()).toBeGreaterThan(once + 100);
  });
  test('batida tira o bônus e guarda a soma simples; cone não muda nada', () => {
    const { go, keeper, ghost, sum } = lap();
    go(100);
    expect(keeper.view.multiplier).toBeGreaterThan(1);
    const { body } = ghost.frame.car;
    const before = { ...keeper.view };
    body.hits++;
    body.hitCone = true;
    body.hitSpeed = 9;
    go(0.25);
    expect(keeper.view.multiplier).toBe(before.multiplier);
    expect(sum()).toBeGreaterThanOrEqual(before.combo);
    body.hits++;
    body.hitCone = false;
    go(0.25);
    expect(keeper.view.multiplier).toBe(1);
    expect(keeper.view.total).toBeGreaterThan(950);
    expect(keeper.view.total).toBeLessThan(1010);
    expect(keeper.view.note).toMatch(/Bateu/);
  });
  test('rodar termina o combo e não pontua', () => {
    const { go, keeper } = lap();
    go(60);
    go(1, { speed: 15, angle: () => 120 });
    expect(keeper.view.multiplier).toBe(1);
    expect(keeper.view.note).toMatch(/Rodou/);
    const { total } = keeper.view;
    go(20, { speed: 15, angle: () => 150 });
    expect(keeper.view.total + keeper.view.combo).toBe(total);
  });
  test('fora da pista não pontua', () => {
    const { go, sum } = lap();
    go(60, { ...good, offset: () => 8 });
    expect(sum()).toBe(0);
  });
  test('a zona de dentro vale 1,3 e sobe o combo', () => {
    const inside = lap(LOOP, 180);
    inside.go(29, { ...good, offset: () => 3 });
    const outside = lap(LOOP, 180);
    outside.go(29, { ...good, offset: () => -3 });
    expect(inside.sum()).toBeGreaterThan(outside.sum() * 1.1);
    expect(inside.keeper.view.multiplier).toBe(1.25);
    expect(outside.keeper.view.multiplier).toBe(1);
  });
  test('trocar de lado sobe o combo', () => {
    const { go, keeper } = lap();
    go(20);
    const { multiplier } = keeper.view;
    go(19, { ...good, angle: () => -38 });
    expect(multiplier).toBe(1);
    expect(keeper.view.multiplier).toBe(1.25);
  });
  test('uma volta é uma tentativa: guarda o recorde e recomeça; com corte, não vale', () => {
    const { go, keeper } = lap();
    go(route.length + 5);
    expect(keeper.lastLap).toBeGreaterThan(5000);
    expect(keeper.view.best).toBe(keeper.lastLap);
    expect(keeper.view.note).toMatch(/Volta completa/);
    const { best } = keeper.view;
    const cheat = lap();
    cheat.go(100);
    cheat.ghost.s += 60;
    cheat.go(route.length);
    expect(cheat.keeper.lastLap).toBeGreaterThan(0);
    expect(cheat.keeper.view.best).toBe(0);
    expect(best).toBeGreaterThan(0);
  });
  test('o modo Desafio mostra a mesma visão a cada quadro', () => {
    const mode = new ChallengeMode(LOOP, 1234);
    mode.reset(createSnapshot());
    expect(mode.view).toMatchObject({ mode: 'desafio', score: { total: 0, best: 1234 } });
  });
});

describe('desconto por girar para o mesmo lado, no pátio', () => {
  /** Carro em arco: `side` +1 esquerda; `deg` 0 anda sem derrapar. Devolve quanto rendeu. */
  function yard() {
    const keeper = new ScoreKeeper(PATIO);
    const f = createFrame();
    const { car } = f;
    for (const w of car.wheels) w.contact = true;
    car.speed = car.forwardSpeed = 15;
    let course = 0;
    const sum = (): number => keeper.view.total + keeper.view.combo;
    const go = (metres: number, side: number, radius = 35, deg = 38): number => {
      const before = sum();
      for (let i = 0; i < (metres / 15) * 60; i++) {
        course += deg === 0 ? 0 : ((side * 15) / radius) * (1 / 60);
        car.velocity.x = 15 * Math.sin(course);
        car.velocity.z = 15 * Math.cos(course);
        car.position.x += car.velocity.x / 60;
        car.position.z += car.velocity.z / 60;
        car.driftAngle = (side * deg * Math.PI) / 180;
        keeper.step(f);
      }
      return sum() - before;
    };
    keeper.reset(car);
    return { go, keeper };
  }
  const turn = Math.PI * 2 * 35;
  test('quatro voltas de 35 m de raio: a quarta não paga', () => {
    const { go } = yard();
    const laps = [1, 1, 1, 1].map((side) => go(turn, side));
    expect(laps[0]).toBeGreaterThan(1500);
    expect(laps[2]).toBeGreaterThan(100);
    expect(laps[3]).toBeLessThan(5);
  });
  test('soltar o drift por menos de 40 m não zera; andar 40 m zera', () => {
    for (const [metres, pays] of [
      [30, false],
      [45, true],
    ] as const) {
      const { go } = yard();
      go(turn * 3.1, 1);
      go(metres, 1, 35, 0);
      const again = go(40, 1);
      if (pays) expect(again).toBeGreaterThan(300);
      else expect(again).toBeLessThan(5);
    }
  });
  test('trocar de lado de verdade zera, mesmo depois de zerado ou com o combo já guardado', () => {
    for (const rest of [0, 30]) {
      const { go } = yard();
      go(turn * 3.1, 1);
      if (rest) go(rest, 1, 35, 0);
      go(20, -1);
      expect(go(40, -1)).toBeGreaterThan(300);
    }
  });
  test('um toque curto para o outro lado não zera', () => {
    const { go } = yard();
    go(turn * 3.1, 1);
    go(6, -1);
    expect(go(40, 1)).toBeLessThan(5);
  });
});

describe('com a física real no pátio', () => {
  test('um drift de verdade pontua, e insistir no mesmo círculo rende cada vez menos', () => {
    const keeper = new ScoreKeeper(PATIO);
    const at: number[] = [];
    drive(
      new CircleDemo({ done: false }, 60),
      { track: PATIO, spawn: { x: 40, z: -62, heading: 0 } },
      (rig) => {
        if (rig.recorder.length === 1) keeper.reset(rig.car);
        keeper.step(rig.frame);
        if (rig.recorder.length % 900 === 0) at.push(keeper.view.total + keeper.view.combo);
      },
    );
    expect(at[1]).toBeGreaterThan(400);
    expect(at[3] - at[2]).toBeLessThan(0.1 * at[2]);
  });
  test('um círculo grande, para o mesmo lado, também para de render', () => {
    const keeper = new ScoreKeeper(PATIO);
    const at: number[] = [];
    let wide = 0;
    const rig = drive(
      script(120, (t) => ({
        throttle: t < 3 || t > 3.5 ? 1 : 0,
        steer: t > 3 ? 1 : 0,
        handbrake: t > 3 && t < 3.5 ? 1 : 0,
      })),
      { track: PATIO, assist: ASSIST_PRESETS.intermediario, spawn: PATIO.spawn },
      (r) => {
        if (r.recorder.length === 1) keeper.reset(r.car);
        keeper.step(r.frame);
        wide = Math.max(wide, Math.hypot(r.car.position.x - PATIO.spawn.x, r.car.position.z - PATIO.spawn.z));
        if (Math.round(r.car.time * 60) % 1800 === 0) at.push(keeper.view.total + keeper.view.combo);
      },
    );
    console.log(`círculo grande: ${at.map(Math.round).join(' / ')} pontos em 30/60/90/120 s`);
    expect(rig.car.body.hits).toBe(0);
    expect(wide).toBeGreaterThan(40);
    expect(at[0]).toBeGreaterThan(1000);
    expect(at[3]).toBeLessThan(at[1] + 1);
    expect(keeper.view.note).toMatch(/mesmo lado/);
  });
  test('girar no lugar em primeira marcha não rende', () => {
    const keeper = new ScoreKeeper(PATIO);
    const rig = drive(
      script(20, () => ({ steer: 1, throttle: 1, handbrake: 0 })),
      { track: PATIO, assist: ASSIST_PRESETS.simulacao },
      (r) => {
        if (r.recorder.length === 1) keeper.reset(r.car);
        keeper.step(r.frame);
      },
    );
    const all = keeper.view.total + keeper.view.combo;
    console.log(`20 s girando no lugar: ${all.toFixed(0)} pontos, ${rig.car.speed.toFixed(1)} m/s`);
    expect(all).toBeLessThan(700);
  });
});

describe('trocas de lado (PJ-06) e nota por curva (PJ-07)', () => {
  /** Grava o fantasma andando `metres` com o plano dado. */
  function tape(parts: [number, Parameters<Ghost['step']>[0]][], start = 0): Recorder {
    const rec = new Recorder(120);
    const ghost = new Ghost(route, start);
    for (const [metres, plan] of parts)
      for (let i = 0; i < Math.round((metres / plan.speed) * 60); i++) rec.push(ghost.step(plan));
    return rec;
  }
  const at = (deg: number) => ({ speed: 15, angle: () => deg });

  test('a troca controlada conta', () => {
    expect(
      transitionsOf(
        tape([
          [30, at(30)],
          [30, at(-30)],
          [30, at(30)],
        ]),
      ),
    ).toHaveLength(2);
  });
  test('reta longa, rodada e zigue-zague curto não contam', () => {
    const straight = tape([
      [30, at(30)],
      [40, at(0)],
      [30, at(-30)],
    ]);
    const spin = tape([
      [30, at(30)],
      [15, at(150)],
      [30, at(-30)],
    ]);
    const zigzag = tape(Array.from({ length: 10 }, (_, i) => [6, at(i % 2 ? 30 : -30)] as const) as never);
    for (const log of [straight, spin, zigzag]) expect(transitionsOf(log)).toEqual([]);
  });
  test('cada curva percorrida ganha uma nota, e de lado vale mais que reto', () => {
    const drift = cornerGrades(tape([[520, at(38)]]), LOOP);
    const flat = cornerGrades(tape([[520, at(0)]]), LOOP);
    expect(drift.map((c) => c.name)).toEqual(LOOP.corners!.map((c) => c.name));
    drift.forEach((c, i) => expect(c.grade).toBeGreaterThan(flat[i].grade));
  });
  test('a câmera só olha adiante no sentido da volta', () => {
    const corner = LOOP.corners![0];
    const line = new RouteLine(LOOP.route!);
    const p = line.pose(corner.from);
    line.locate(p.x, p.z);
    expect(curveAhead(line, p.x, p.z, p.heading, 15)).not.toBe(0);
    expect(curveAhead(line, p.x, p.z, p.heading + Math.PI, 15)).toBe(0);
  });
});
