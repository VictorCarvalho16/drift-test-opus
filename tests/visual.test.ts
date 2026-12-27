import { beforeAll, describe, expect, it } from 'vitest';
import { WET_ROUTE, wetRoute } from '../dev/wet-route';
import { BASE_SETUP, createSnapshot, neutralControls, radToDeg } from '../src/contracts';
import { DEMO_ASSISTS, RouteLine } from '../src/modes';
import { shutter } from '../src/render/motion-blur';
import { DriverAssist, DT, Simulation } from '../src/sim';
import { AXIS, BUILDINGS, distanceToBox, FAROL } from '../src/world/farol';
import { LANDMARKS, wireSpans } from '../src/world/landmarks';
import { sectorAt, SECTORS } from '../src/world/sectors';
import { initPhysics, RAPIER } from './helpers/drive';

describe('trechos da volta', () => {
  it('são quatro, e cada um tem paleta e luz próprias', () => {
    const seen = new Set(BUILDINGS.map((b) => b.sector));
    expect([...seen].sort()).toEqual(Object.keys(SECTORS).sort());
    const styles = Object.values(SECTORS);
    expect(new Set(styles.map((s) => s.lamp)).size).toBe(4);
    const tones = styles.flatMap((s) => Object.values(s.tones).flat());
    expect(new Set(tones).size).toBe(tones.length);
  });
  it('mudam em reta, nunca no meio de uma curva', () => {
    for (const c of AXIS.corners) expect(sectorAt(c.from)).toBe(sectorAt(c.to));
  });
  it('os marcos ficam fora da pista e dos prédios', () => {
    for (const l of Object.values(LANDMARKS)) {
      const half = Math.hypot(l.w, l.d) / 2;
      for (const p of AXIS.points) expect(Math.hypot(p.x - l.x, p.z - l.z)).toBeGreaterThan(half + 7);
      const box = { x: l.x, z: l.z, w: l.w, d: l.d, heading: l.heading };
      for (const b of BUILDINGS)
        for (const u of [-1, 0, 1])
          for (const v of [-1, 0, 1]) {
            const [px, pz] = [(u * b.w) / 2, (v * b.d) / 2];
            const [s, c] = [Math.sin(b.heading), Math.cos(b.heading)];
            const at = [b.x + px * c + pz * s, b.z - px * s + pz * c] as const;
            expect(distanceToBox({ ...b, ...box }, ...at)).toBeGreaterThan(0);
          }
    }
  });
  it('fio que passaria por dentro de um prédio não é desenhado', () => {
    const b = BUILDINGS.find((o) => o.h > 9)!;
    const post = (x: number): { x: number; z: number; yaw: number } => ({ x, z: b.z, yaw: 0 });
    expect(wireSpans([post(b.x - 30), post(0), post(b.x + 30)])).toEqual([]);
  });
});

describe('desfoque do replay', () => {
  it('não deixa rastro em pausa, corte ou salto da câmera', () => {
    expect(shutter(0, 0.3, false)).toBe(0);
    expect(shutter(1 / 60, 0.3, true)).toBe(0);
    expect(shutter(1 / 60, 30, false)).toBe(0);
  });
  it('tem o mesmo tempo de exposição em qualquer taxa de quadros', () => {
    expect(shutter(1 / 60, 0.3, false)).toBeCloseTo(0.5);
    expect(shutter(1 / 30, 0.6, false)).toBeCloseTo(0.25);
    expect(shutter(1 / 240, 0.1, false)).toBe(1);
  });
});

describe('percurso repetível da cena C', () => {
  beforeAll(initPhysics);
  const lap = (): { inside: number; hits: number; end: number; x: number } => {
    const r = wetRoute();
    const sim = new Simulation(
      RAPIER,
      FAROL,
      BASE_SETUP,
      r.start,
      WET_ROUTE.speed,
      WET_ROUTE.gear,
      'molhado',
    );
    const car = createSnapshot();
    sim.read(car);
    const help = new DriverAssist();
    const raw = neutralControls();
    const line = new RouteLine(FAROL.route!);
    line.locate(car.position.x, car.position.z);
    let [all, drift] = [0, 0];
    for (let i = 0; i < 20 / DT && r.control(car, raw); i++) {
      sim.step(help.update(raw, car, BASE_SETUP, DEMO_ASSISTS, DT));
      sim.read(car);
      line.follow(car.position.x, car.position.z);
      if (line.s < 172 || line.s > 222) continue;
      all++;
      const a = radToDeg(car.driftAngle);
      if (a > 15 && a < 50) drift++;
    }
    sim.dispose();
    return { inside: drift / all, hits: car.body.hits, end: line.s, x: car.position.x };
  };
  it('faz o Cotovelo do Farol em drift no molhado, sem bater, sempre igual', () => {
    const a = lap();
    expect(a.end).toBeGreaterThan(WET_ROUTE.to - 2);
    expect(a.hits).toBe(0);
    expect(a.inside).toBeGreaterThan(0.9);
    expect(lap()).toEqual(a);
  });
});
