import { beforeAll, expect, test } from 'vitest';
import { Replay } from '../src/app/replay';
import { BASE_SETUP, neutralInput, TELEMETRY_RATE, REPLAY_SECONDS } from '../src/contracts';
import { createFrame, Recorder } from '../src/modes/recorder';
import { flat, initPhysics, makeSim } from './helpers/drive';

beforeAll(initPhysics);
test('replay de 30 s volta ao cone em pé e repete a batida sem alterar a simulação', () => {
  const track = {
    ...flat,
    cones: [
      { x: 0, z: 10 },
      { x: 20, z: 10 },
    ],
  };
  const sim = makeSim({}, 10, 2, track);
  const recorder = new Recorder();
  const frame = createFrame();
  const input = { ...neutralInput(), gear: 2, clutch: 1 };
  let hit = -1;
  let before = sim.props.slice(),
    impact = before;
  for (let i = 0; i < REPLAY_SECONDS * TELEMETRY_RATE; i++) {
    for (let j = 0; j < 4; j++) sim.step(input);
    sim.read(frame.car);
    recorder.push(frame, sim.props);
    if (hit < 0) {
      if (frame.car.body.hitCone) {
        hit = i;
        impact = sim.props.slice();
      } else before = sim.props.slice();
    }
  }
  const end = sim.props.slice();
  sim.dispose();
  expect(hit).toBeGreaterThan(0);
  const log = recorder.copy();
  const bytes = log.base!.byteLength + log.changes.reduce((sum, c) => sum + (c?.byteLength ?? 0), 0);
  console.log({ car: log.data.byteLength, cones: bytes, hit });
  const r = new Replay({ log, setup: BASE_SETUP }, null, track);
  const start = r.props!.slice();
  r.seek(r.seconds);
  const matches = (pose: Float32Array) => {
    for (let j = 0; j < pose.length; j++) expect(Math.abs(pose[j] - r.props![j])).toBeLessThan(0.0041);
  };
  matches(end);
  expect(r.props).not.toEqual(start);
  r.seek((hit - 1) / TELEMETRY_RATE);
  matches(before);
  expect(before[6]).toBeCloseTo(1, 2);
  r.seek(hit / TELEMETRY_RATE);
  matches(impact);
  r.play(true);
  r.advance(0.1);
  expect(r.props).not.toEqual(start);
  const stopped = r.props!.slice();
  r.play(false);
  r.advance(2);
  expect(r.props).toEqual(stopped);
  r.seek(0);
  expect(r.props).toEqual(start);
});

test('o anel e a cópia parcial preservam batidas anteriores ao primeiro quadro', () => {
  const rec = new Recorder(3 / TELEMETRY_RATE);
  const props = new Float32Array([0, 0, 0, 0, 0, 0, 1]);
  const frame = createFrame();
  for (const x of [0, 1, 1, 2, 3, 4]) {
    props[0] = x;
    rec.push(frame, props);
  }
  const copy = rec.copy(1);
  expect(rec.copy().propsAt(0)?.[0]).toBe(2);
  for (const x of [5, 6, 7, 8]) {
    props[0] = x;
    rec.push(frame, props);
  }
  expect(copy.propsAt(0)?.[0]).toBe(3);
  expect(copy.propsAt(1)?.[0]).toBe(4);
});
