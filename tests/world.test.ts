import { beforeAll, describe, expect, it } from 'vitest';
import {
  BASE_SETUP,
  clamp,
  createSnapshot,
  degToRad,
  neutralInput,
  type BoxDef,
  type RoutePoint,
} from '../src/contracts';
import { freeReach } from '../src/render/chase-camera';
import { CAR, DT, Simulation } from '../src/sim';
import { AXIS, distanceToBox, FAROL } from '../src/world/farol';
import { sideways } from '../src/world/route';
import { initPhysics, RAPIER } from './helpers/drive';

const route = FAROL.route!;
const corners = FAROL.corners!;
const n = route.length;
const next = (i: number): RoutePoint => route[(i + 1) % n];
const gap = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(b.x - a.x, b.z - a.z);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Direção do trecho que sai do ponto i. */
const heading = (i: number): number => Math.atan2(next(i).x - route[i % n].x, next(i).z - route[i % n].z);
/** Distância da largada até cada ponto, medida só pelo contrato. */
const along = route.reduce<number[]>((s, _, i) => [...s, i ? s[i - 1] + gap(route[i - 1], route[i]) : 0], []);
const length = along[n - 1] + gap(route[n - 1], route[0]);
const walls = FAROL.solids.filter((b) => b.kind === 'wall');

describe('Volta do Farol Velho', () => {
  it('fecha a volta, com pontos a cada 2 a 4 m e 700 a 1100 m', () => {
    route.forEach((p, i) => {
      expect(gap(p, next(i))).toBeGreaterThanOrEqual(2);
      expect(gap(p, next(i))).toBeLessThanOrEqual(4);
      // Sem quina: a direção muda no máximo 12 graus entre trechos
      expect(Math.abs(wrap(heading(i + 1) - heading(i)))).toBeLessThan(degToRad(12));
    });
    const turned = route.reduce((s, _, i) => s + wrap(heading(i + 1) - heading(i)), 0);
    expect(Math.abs(turned)).toBeCloseTo(Math.PI * 2, 5);
    expect(length).toBeGreaterThan(700);
    expect(length).toBeLessThan(1100);
  });

  it('tem 10 a 14 m de largura útil', () => {
    for (const p of route) {
      expect(p.width).toBeGreaterThanOrEqual(10);
      expect(p.width).toBeLessThanOrEqual(14);
    }
  });

  it('não cruza nem encosta em outro trecho da própria pista', () => {
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const apart = Math.min(along[j] - along[i], length - along[j] + along[i]);
        if (apart > 60) expect(gap(route[i], route[j])).toBeGreaterThan(30);
      }
  });

  it('tem 6 a 9 curvas nomeadas, com raio de 12 a 40 m e o lado certo', () => {
    expect(corners.length).toBeGreaterThanOrEqual(6);
    expect(corners.length).toBeLessThanOrEqual(9);
    expect(new Set(corners.map((c) => c.name)).size).toBe(corners.length);
    corners.forEach((c, k) => {
      expect(c.to).toBeGreaterThan(c.from);
      expect(c.to).toBeLessThanOrEqual(length);
      if (k) expect(c.from).toBeGreaterThanOrEqual(corners[k - 1].to);
      const a = along.findIndex((s) => s >= c.from - 0.01);
      const b = along.findIndex((s) => s >= c.to - 0.01);
      const turn = wrap(heading(b) - heading(a - 1 < 0 ? n - 1 : a - 1));
      const radius = (c.to - c.from) / Math.abs(turn);
      expect(radius).toBeGreaterThan(12);
      expect(radius).toBeLessThan(40);
      expect(turn > 0 ? 'esquerda' : 'direita').toBe(c.side);
    });
  });

  it('só tem curvatura dentro das curvas declaradas', () => {
    route.forEach((_, i) => {
      const bent = Math.abs(wrap(heading(i + 1) - heading(i))) > 0.02;
      const s = along[(i + 1) % n];
      if (bent) expect(corners.some((c) => s >= c.from - 0.1 && s <= c.to + 0.1)).toBe(true);
    });
  });

  it('liga pelo menos duas trocas de lado seguidas e tem uma reta de 100 m', () => {
    const links = corners.map((c, i) => {
      const after = corners[(i + 1) % corners.length];
      return { swap: after.side !== c.side, straight: (after.from - c.to + length) % length };
    });
    const linked = links.map((l) => l.swap && l.straight < 60);
    expect(linked.some((ok, i) => ok && linked[(i + 1) % linked.length])).toBe(true);
    expect(Math.max(...links.map((l) => l.straight))).toBeGreaterThanOrEqual(100);
  });

  it('nenhuma caixa invade a largura útil', () => {
    expect(FAROL.solids.length).toBeLessThanOrEqual(400);
    for (const p of AXIS.points)
      for (let u = -1; u <= 1; u += 0.125) {
        const q = sideways(p, (u * p.width) / 2);
        expect(Math.min(...FAROL.solids.map((b) => distanceToBox(b, q.x, q.z)))).toBeGreaterThan(0.2);
      }
  });

  it('os muros cercam os dois lados sem fresta', () => {
    // Anda rente à face de cada muro: em qualquer ponto há uma caixa a menos de meio metro
    for (const side of [1, -1])
      AXIS.points.forEach((p, i) => {
        const after = AXIS.points[(i + 1) % n];
        const a = sideways(p, side * (p.width / 2 + 0.85));
        const b = sideways(after, side * (after.width / 2 + 0.85));
        for (let t = 0; t < 1; t += 0.1) {
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          expect(Math.min(...walls.map((w) => distanceToBox(w, x, z)))).toBeLessThan(0.1);
        }
      });
    for (const w of walls) expect(w.h).toBeGreaterThanOrEqual(0.8);
  });

  it('larga dentro da pista, virado para a corrida e em uma reta', () => {
    const { spawn } = FAROL;
    const i = route.findIndex((p) => gap(p, spawn) < 2);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(Math.abs(wrap(spawn.heading - heading(i)))).toBeLessThan(0.02);
    expect(corners[0].from - along[i]).toBeGreaterThan(80);
    expect(Math.min(...FAROL.solids.map((b) => distanceToBox(b, spawn.x, spawn.z)))).toBeGreaterThan(4);
  });
});

describe('câmera de perseguição', () => {
  const block: BoxDef = { x: 0, z: 10, w: 6, d: 4, h: 12, heading: 0, kind: 'building' };
  it('para antes do prédio e ignora o que não está no caminho', () => {
    expect(freeReach([block], 0, 0, 0, 10)).toBeCloseTo((10 - 2 - 0.4) / 10, 5);
    expect(freeReach([block], 0, 0, 0, -10)).toBe(1);
    expect(freeReach([block], 8, 0, 0, 10)).toBe(1);
    expect(freeReach([{ ...block, heading: Math.PI / 2 }], 0, 0, 0, 10)).toBeCloseTo((10 - 3 - 0.4) / 10, 5);
  });
  it('nunca fica dentro de um prédio do circuito', () => {
    const tall = FAROL.solids.filter((b) => b.h > 1.3);
    for (const p of AXIS.points)
      for (const lat of [-0.45, 0, 0.45])
        for (let a = 0; a < Math.PI * 2; a += 0.3) {
          const c = sideways(p, lat * p.width);
          const dx = Math.sin(a) * 5.4;
          const dz = Math.cos(a) * 5.4;
          const k = freeReach(tall, c.x, c.z, dx, dz);
          const near = Math.min(...tall.map((b) => distanceToBox(b, c.x + dx * k, c.z + dz * k)));
          expect(near).toBeGreaterThan(0.2);
        }
  });
});

describe('volta com a física', () => {
  beforeAll(initPhysics);
  it('um piloto simples dá a volta inteira sem encostar em nada', () => {
    const sim = new Simulation(RAPIER, FAROL, BASE_SETUP);
    const car = createSnapshot();
    const input = { ...neutralInput(), gear: 2 };
    let k = 0;
    let laps = 0;
    sim.read(car);
    for (let i = 0; i < 240 * 110 && laps < 1; i++) {
      while (gap(route[(k + 1) % n], car.position) < gap(route[k], car.position)) {
        k = (k + 1) % n;
        if (k === 0) laps++;
      }
      const goal = route[(k + 3) % n];
      const aim = wrap(Math.atan2(goal.x - car.position.x, goal.z - car.position.z) - car.heading);
      const steer = Math.atan((2 * CAR.wheelbase * Math.sin(aim)) / gap(goal, car.position));
      input.steer = clamp(steer / degToRad(BASE_SETUP.steerLockDeg), -1, 1);
      input.throttle = clamp((11 - car.speed) * 0.25, 0, 0.6);
      sim.step(input);
      sim.read(car);
    }
    expect(laps).toBe(1);
    expect(car.body.hits).toBe(0);
    expect(car.time).toBeGreaterThan(length / 12);
    expect(DT * car.step).toBeCloseTo(car.time, 1);
    sim.dispose();
  });

  it.each([0, 1.2, -1.2])('batendo de frente a 25 m/s (desvio %s rad), o carro continua na pista', (turn) => {
    for (let i = 5; i < n; i += 23)
      for (const side of [1, -1]) {
        const p = AXIS.points[i];
        const pose = { x: p.x, z: p.z, heading: p.heading + side * (Math.PI / 2) + turn * 0.6 };
        const sim = new Simulation(RAPIER, FAROL, BASE_SETUP, pose, 25, 3);
        const car = createSnapshot();
        for (let k = 0; k < 360; k++) sim.step(neutralInput());
        sim.read(car);
        const near = Math.min(...AXIS.points.map((q) => gap(q, car.position) - q.width / 2));
        expect(near).toBeLessThan(0.5);
        expect(car.position.y).toBeLessThan(1);
        sim.dispose();
      }
  });
});
