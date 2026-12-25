import { beforeAll, describe, expect, test } from 'vitest';
import { createSnapshot, neutralInput, type CarSnapshot, type TrackDef } from '../src/contracts';
import { flat, initPhysics, makeSim } from './helpers/drive';

beforeAll(initPhysics);

const wall = (heading = 0): TrackDef => ({
  ...flat,
  solids: [{ x: 0, z: 12, w: 80, h: 1.2, d: 1, heading, kind: 'wall' }],
});
function run(
  track: TrackDef,
  speed: number,
  seconds: number,
  steer = 0,
): { s: CarSnapshot; log: CarSnapshot['body'][] } {
  const sim = makeSim({}, speed, 2, track);
  const s = createSnapshot();
  const log: CarSnapshot['body'][] = [];
  let seen = 0;
  for (let i = 0; i < 240 * seconds; i++) {
    sim.step({ ...neutralInput(), gear: 2, clutch: 1, steer });
    sim.read(s);
    if (s.body.hits !== seen) log.push({ ...s.body });
    seen = s.body.hits;
  }
  return { s, log };
}

describe('batidas da carroceria', () => {
  test('muro de frente: uma batida, tão forte quanto a velocidade que o carro perdeu', () => {
    for (const speed of [4, 12, 25]) {
      const { log } = run(wall(), speed, 6);
      expect(log.length, `${speed} m/s`).toBeGreaterThanOrEqual(1);
      expect(log[0].hitCone).toBe(false);
      expect(log[0].hitSpeed / speed, `${speed} m/s`).toBeGreaterThan(0.6);
      expect(log[0].hitSpeed / speed, `${speed} m/s`).toBeLessThan(1.4);
      expect(log.length).toBeLessThanOrEqual(3);
    }
  });

  test('raspar no muro em ângulo raso bate mais fraco que de frente e avisa o raspão', () => {
    const sim = makeSim({}, 15, 2, wall(1.4));
    const s = createSnapshot();
    let scrape = 0;
    let top = 0;
    for (let i = 0; i < 240 * 3; i++) {
      sim.step({ ...neutralInput(), gear: 2, clutch: 1 });
      sim.read(s);
      scrape = Math.max(scrape, s.body.scrape);
      top = Math.max(top, s.body.hitSpeed);
    }
    expect(s.body.hits).toBeGreaterThan(0);
    expect(top).toBeLessThan(9);
    expect(scrape).toBeGreaterThan(5);
  });

  test('cone conta como cone', () => {
    const { log } = run({ ...flat, cones: [{ x: 0, z: 10 }] }, 10, 2);
    expect(log.map((h) => h.hitCone)).toContain(true);
    expect(log.every((h) => h.hitCone)).toBe(true);
  });

  test('frear, acelerar e virar sem bater não conta como batida', () => {
    const sim = makeSim({ powerCv: 450 }, 25, 2);
    const s = createSnapshot();
    for (let i = 0; i < 240 * 6; i++) {
      sim.step({
        ...neutralInput(),
        gear: 2,
        throttle: i % 480 < 240 ? 1 : 0,
        brake: i % 480 < 240 ? 0 : 1,
        steer: Math.sin(i / 60),
        handbrake: i % 700 < 90 ? 1 : 0,
      });
      sim.read(s);
    }
    expect(s.body.hits).toBe(0);
    expect(s.body.scrape).toBe(0);
  });
});
