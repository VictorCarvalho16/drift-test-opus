import { beforeAll, describe, expect, test } from 'vitest';
import {
  ASSIST_PRESETS,
  createSnapshot,
  GRAVITY,
  neutralControls,
  neutralInput,
  radToDeg,
  RANGES,
  type DriverInput,
  type Weather,
} from '../src/contracts';
import { cgHeight, DriverAssist, DT, Simulation } from '../src/sim';
import { Car, GROUP_WORLD } from '../src/sim/car';
import { flat, initPhysics, makeSim, RAPIER, setupWith } from './helpers/drive';

beforeAll(initPhysics);
const input = (p: Partial<DriverInput>): DriverInput => ({ ...neutralInput(), ...p });
const total = (s: ReturnType<typeof createSnapshot>): number => s.wheels.reduce((n, w) => n + w.load, 0);
/** Gerador simples com semente, para entradas aleatórias repetíveis. */
const random = (seed: number) => (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('1. em repouso, as cargas somam o peso (±2%) e o carro não anda', () => {
  const s = createSnapshot();
  const sim = makeSim();
  for (let i = 0; i < 240 * 4; i++) sim.step(input({}));
  sim.read(s);
  expect(Math.abs(total(s) / (1280 * GRAVITY) - 1)).toBeLessThan(0.02);
  expect((s.wheels[0].load + s.wheels[1].load) / total(s)).toBeCloseTo(0.53, 2);
  expect(s.speed).toBeLessThan(0.01);
});

test('3. mesma entrada, mesmo hash; 30, 60 e 144 FPS dão o mesmo resultado', () => {
  const run = (fps: number): string => {
    const sim = makeSim({}, 12, 2);
    const help = new DriverAssist();
    const s = createSnapshot();
    sim.read(s);
    let acc = 0;
    let n = 0;
    while (n < 240 * 12) {
      acc += 1 / fps;
      while (acc >= DT - 1e-9 && n < 240 * 12) {
        acc -= DT;
        const t = n * DT;
        const raw = { ...neutralControls(), throttle: t % 3 < 2.4 ? 1 : 0, steer: Math.sign(Math.sin(t)) };
        sim.step(help.update(raw, s, setupWith(), ASSIST_PRESETS.iniciante, DT));
        sim.read(s);
        n++;
      }
    }
    return sim.hash();
  };
  const base = run(60);
  expect(run(60)).toBe(base);
  expect(run(30)).toBe(base);
  expect(run(144)).toBe(base);
});

test('3. no molhado também: mesma entrada, mesmo hash; e diferente do seco', () => {
  const run = (weather: Weather): string => {
    const sim = makeSim({}, 14, 2, flat, weather);
    for (let i = 0; i < 240 * 4; i++)
      sim.step(input({ gear: 2, throttle: 0.7, steer: Math.sin(i / 200) * 0.4 }));
    return sim.hash();
  };
  expect(run('molhado')).toBe(run('molhado'));
  expect(run('molhado')).not.toBe(run('seco'));
});

test.each(['seco', 'molhado'] as const)(
  '2 e 4. 10 min de entradas aleatórias (%s): sem NaN, sem atravessar o chão, força sempre no limite',
  (weather) => {
    const rnd = random(77);
    const s = createSnapshot();
    const sim = makeSim({}, 0, 1, flat, weather);
    const raw = neutralControls();
    const help = new DriverAssist();
    const presets = Object.values(ASSIST_PRESETS);
    let cfg = presets[0];
    sim.read(s);
    let bad = 0;
    for (let i = 0; i < 240 * 600; i++) {
      if (i % 60 === 0) {
        raw.throttle = rnd() < 0.7 ? 1 : 0;
        raw.brake = rnd() < 0.15 ? 1 : 0;
        raw.handbrake = rnd() < 0.1 ? 1 : 0;
        raw.clutch = rnd() < 0.08 ? 1 : 0;
        raw.steer = Math.floor(rnd() * 3) - 1;
        raw.shift = rnd() < 0.05 ? (rnd() < 0.5 ? 1 : -1) : 0;
        if (i % 9600 === 0) cfg = presets[Math.floor(rnd() * presets.length)];
        // Longe demais do centro: recomeça ali mesmo, sem apagar o histórico de solavancos
        if (Math.hypot(s.position.x, s.position.z) > 450) sim.reset(setupWith(), flat.spawn, 0, 1, weather);
      } else raw.shift = 0;
      sim.step(help.update(raw, s, setupWith(), cfg, DT));
      sim.read(s);
      const sum = s.position.x + s.position.y + s.position.z + s.rpm + s.yawRate + total(s);
      if (!Number.isFinite(sum) || s.position.y < 0.2 || s.position.y > 2 || s.speed > 90) bad++;
      for (const w of s.wheels)
        if (w.gripUse > 1 + 1e-9 || Math.abs(w.fx) + Math.abs(w.fy) > 4 * w.load + 1) bad++;
    }
    expect(bad).toBe(0);
  },
);

test('qualquer ajuste dentro das faixas, seco ou molhado, roda sem NaN nem força acima do limite', () => {
  const rnd = random(2026);
  const s = createSnapshot();
  let bad = 0;
  for (let n = 0; n < 60; n++) {
    const p: Record<string, unknown> = {};
    // Metade dos sorteios vai para as pontas das faixas
    for (const [id, [lo, hi]] of Object.entries(RANGES)) {
      const x = rnd();
      p[id] = n % 2 === 0 ? (x < 0.5 ? lo : hi) : lo + (hi - lo) * x;
    }
    p.diff = (['open', 'lsd', 'welded'] as const)[n % 3];
    p.compoundFront = 1 + Math.floor(rnd() * 3);
    p.compoundRear = 1 + Math.floor(rnd() * 3);
    const setup = setupWith(p);
    const sim = makeSim(setup, 15, 2, flat, n % 4 < 2 ? 'seco' : 'molhado');
    const help = new DriverAssist();
    const raw = neutralControls();
    const cfg = Object.values(ASSIST_PRESETS)[n % 3];
    sim.read(s);
    help.reset(2);
    for (let i = 0; i < 240 * 8; i++) {
      if (i % 60 === 0) {
        raw.throttle = rnd() < 0.7 ? 1 : 0;
        raw.brake = rnd() < 0.15 ? 1 : 0;
        raw.handbrake = rnd() < 0.15 ? 1 : 0;
        raw.steer = Math.floor(rnd() * 3) - 1;
      }
      sim.step(help.update(raw, s, setup, cfg, DT));
      sim.read(s);
      const sum = s.position.x + s.position.y + s.position.z + s.rpm + s.yawRate + total(s);
      if (!Number.isFinite(sum) || s.position.y < 0.2 || s.position.y > 2 || s.speed > 90) bad++;
      for (const w of s.wheels) if (w.gripUse > 1 + 1e-9 || Math.abs(w.steer) > 1.5) bad++;
    }
    sim.dispose();
  }
  expect(bad).toBe(0);
});

test('altura livre muda a altura do CG, sem mudar o peso nem fazer o carro pular', () => {
  const s = createSnapshot();
  for (const rideHeightMm of [90, 120, 150]) {
    const sim = makeSim({ rideHeightMm });
    for (let i = 0; i < 240 * 2; i++) sim.step(input({}));
    sim.read(s);
    expect(s.position.y).toBeCloseTo(cgHeight(setupWith({ rideHeightMm })), 3);
    expect(Math.abs(total(s) / (1280 * GRAVITY) - 1)).toBeLessThan(0.02);
    for (const w of s.wheels) expect(Math.abs(w.travel)).toBeLessThan(0.002);
    sim.dispose();
  }
});

test('convergência: positivo aponta as duas rodas do eixo para dentro', () => {
  const s = createSnapshot();
  const sim = makeSim({ toeFrontDeg: 0.4, toeRearDeg: 0.3 });
  sim.step(input({}));
  sim.read(s);
  // Rodas da esquerda viram para a direita (negativo) e vice-versa
  expect(s.wheels.map((w) => +radToDeg(w.steer).toFixed(3))).toEqual([-0.4, 0.4, -0.3, 0.3]);
});

describe('6. suspensão', () => {
  const corner = (p: Parameters<typeof makeSim>[0]) => {
    const sim = makeSim(p, 16.7, 3);
    const s = createSnapshot();
    let early = 0;
    for (let i = 0; i < 240 * 3; i++) {
      sim.step(input({ gear: 3, throttle: 0.2, steer: Math.min(1, i / 24) * 0.16 }));
      sim.read(s);
      if (i === 48) early = s.wheels[1].load;
    }
    return { early, end: s.wheels[1].load, start: 3327 };
  };
  test('amortecedor muda o transitório e mantém a carga final (±2%)', () => {
    const soft = corner({ bumpZeta: 0.2, reboundZeta: 0.3 });
    const hard = corner({ bumpZeta: 1, reboundZeta: 1.5 });
    expect(Math.abs(soft.end / hard.end - 1)).toBeLessThan(0.02);
    // 0,2 s depois do degrau, o carro macio já inclinou mais
    expect(soft.early - hard.early).toBeGreaterThan(150);
  });
  test('na curva à esquerda, a carga passa para a direita', () => {
    const c = corner({});
    expect(c.end).toBeGreaterThan(c.start + 300);
  });
});

describe('7. pneu em baixa velocidade', () => {
  test.each([3, 10, 20])('roda acompanha o carro a %i m/s sem oscilar', (v) => {
    const sim = makeSim({}, v, 3);
    const s = createSnapshot();
    let worst = 0;
    for (let i = 0; i < 240 * 3; i++) {
      sim.step(input({ gear: 3, clutch: 1 }));
      sim.read(s);
      if (i > 240)
        for (const w of s.wheels) worst = Math.max(worst, Math.abs(w.omega * 0.34 - s.forwardSpeed));
    }
    expect(worst).toBeLessThan(0.05 * v);
  });

  test('freado, fica parado em rampa de 10%', () => {
    const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    world.timestep = DT;
    const half = Math.atan(0.1) / 2;
    const q = { x: Math.sin(half), y: 0, z: 0, w: Math.cos(half) };
    // Topo do bloco passa pela origem
    const up = { y: Math.cos(2 * half), z: Math.sin(2 * half) };
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(100, 5, 100)
        .setTranslation(0, -5 * up.y, -5 * up.z)
        .setRotation(q)
        .setCollisionGroups(GROUP_WORLD),
    );
    const car = new Car(RAPIER, world, setupWith(), flat.spawn);
    car.body.setRotation(q, true);
    car.body.setTranslation({ x: 0, y: 0.48 * up.y, z: 0.48 * up.z }, true);
    world.step();
    const s = createSnapshot();
    const run = (seconds: number): void => {
      for (let i = 0; i < 240 * seconds; i++) {
        car.step(input({ brake: 1, clutch: 1 }));
        world.step();
      }
      car.read(s);
    };
    run(3);
    const { x, z } = s.position;
    run(10);
    expect(Math.hypot(s.position.x - x, s.position.z - z)).toBeLessThan(0.02);
    world.free();
  });
});

test('9. drift em malha aberta diverge: sem comando corretivo não há equilíbrio escondido', () => {
  let longest = 0;
  let reached = 0;
  for (const steer of [-0.5, -0.35, -0.25, -0.15, -0.1, -0.05, 0])
    for (const throttle of [0.6, 0.8, 1]) {
      const sim = makeSim({}, 12, 2);
      const s = createSnapshot();
      let run = 0;
      for (let i = 0; i < 240 * 8; i++) {
        const t = i * DT;
        const pull = t < 0.4 ? 1 : 0;
        sim.step(
          input({
            gear: 2,
            throttle: pull ? 0 : throttle,
            handbrake: pull,
            clutch: pull,
            steer: t < 0.6 ? 0.5 : steer,
          }),
        );
        sim.read(s);
        const a = Math.abs(radToDeg(s.driftAngle));
        run = a >= 20 && a <= 45 ? run + DT : 0;
        if (run > 0) reached++;
        longest = Math.max(longest, run);
      }
      sim.dispose();
    }
  console.log('malha aberta: maior tempo seguido entre 20° e 45°:', longest.toFixed(2), 's');
  expect(reached).toBeGreaterThan(0);
  expect(longest).toBeLessThan(2);
});

test('colisão com muro para o carro sem atravessar', () => {
  const track = {
    ...flat,
    solids: [{ x: 0, z: 30, w: 40, d: 1, h: 1.2, heading: 0, kind: 'wall' as const }],
  };
  const sim = new Simulation(RAPIER, track, setupWith(), track.spawn, 30, 4);
  const s = createSnapshot();
  for (let i = 0; i < 240 * 3; i++) {
    sim.step(input({ gear: 4, throttle: 1 }));
    sim.read(s);
    expect(s.position.z).toBeLessThan(29);
  }
});
