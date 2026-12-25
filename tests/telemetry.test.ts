import { describe, expect, test, beforeAll } from 'vitest';
import {
  createAssistReport,
  createSnapshot,
  neutralControls,
  REPLAY_SECONDS,
  TELEMETRY_RATE,
  type TelemetryFrame,
} from '../src/contracts';
import { createFrame, createMode, Recorder, RunTracker } from '../src/modes';
import { BASE_SETUP, ASSIST_PRESETS } from '../src/contracts';
import { PATIO } from '../src/world/patio';
import { initPhysics } from './helpers/drive';
import { drive } from './helpers/record';
import { CircleDemo } from '../src/modes/lessons/circle';

beforeAll(initPhysics);

/** Preenche todo número e sinal do quadro com um valor próprio, inclusive campos que o contrato ganhar depois. */
function fill(o: object, seed: number): number {
  const rec = o as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    const v = rec[key];
    if (typeof v === 'number') rec[key] = Math.fround(++seed + 0.1);
    else if (typeof v === 'boolean') rec[key] = ++seed % 2 === 0;
    else if (v && typeof v === 'object') seed = fill(v, seed);
  }
  return seed;
}
const blank = (): TelemetryFrame => ({
  car: createSnapshot(),
  raw: neutralControls(),
  assist: createAssistReport(),
});

describe('gravador', () => {
  test('devolve todos os campos do quadro', () => {
    const rec = new Recorder(1);
    const a = blank();
    for (const seed of [0, 1000]) {
      fill(a, seed);
      rec.push(a);
      const b = blank();
      rec.read(rec.length - 1, b);
      expect(b).toEqual(a);
    }
  });

  test('guarda só os últimos 30 s, do mais antigo ao mais novo', () => {
    const rec = new Recorder();
    const f = blank();
    const size = REPLAY_SECONDS * TELEMETRY_RATE;
    for (let i = 0; i < size + 500; i++) {
      f.car.step = i;
      rec.push(f);
    }
    expect(rec.length).toBe(size);
    expect(rec.full).toBe(true);
    const out = blank();
    for (const i of [0, 1, size - 501, size - 500, size - 1]) {
      rec.read(i, out);
      expect(out.car.step).toBe(500 + i);
    }
    expect(() => rec.read(size, out)).toThrow(RangeError);
    expect(() => rec.read(-1, out)).toThrow(RangeError);
  });

  test('a cópia não muda quando a gravação continua, mesmo atravessando a emenda do anel', () => {
    const rec = new Recorder(1);
    const f = blank();
    for (let i = 0; i < 90; i++) {
      f.car.step = i;
      rec.push(f);
    }
    const copy = rec.copy(10, 50);
    expect(copy.length).toBe(40);
    rec.clear();
    expect(rec.length).toBe(0);
    for (let i = 0; i < 60; i++) rec.push(f);
    const out = blank();
    for (const i of [0, 19, 20, 39]) {
      copy.read(i, out);
      expect(out.car.step).toBe(40 + i);
    }
  });
});

const median = (x: number[]): number => x.sort((a, b) => a - b)[x.length >> 1];
test('um passo de modo, gravação e medição custa menos de 50 µs e não aloca por quadro', () => {
  // Telemetria real do piloto do círculo, repetida: é o caminho mais caro (drift, volta, pontos)
  const rig = drive(new CircleDemo({ done: false }, 30), {
    track: PATIO,
    spawn: { x: 40, z: -62, heading: 0 },
  });
  const frames: TelemetryFrame[] = [];
  for (let i = 0; i < rig.recorder.length; i++) {
    const f = createFrame();
    rig.recorder.read(i, f);
    frames.push(f);
  }
  const context = () => ({ setup: BASE_SETUP, assists: ASSIST_PRESETS.iniciante, weather: 'seco' as const });
  const modes = [
    createMode('livre', { track: PATIO, context }),
    createMode('desafio', { track: PATIO, context }),
    ...[1, 2, 3, 4, 5, 6, 8].map((lesson) => createMode('escola', { track: PATIO, context, lesson })),
  ];
  for (const mode of modes) {
    const rec = new Recorder();
    mode.reset(frames[0].car);
    const play = (): void => {
      for (const f of frames) {
        rec.push(f);
        mode.step(f);
      }
    };
    for (let i = 0; i < 5; i++) play();
    // Mediana de 9 leituras: uma limpeza de memória do Node no meio estraga uma leitura, não a maioria
    const times: number[] = [];
    const sizes: number[] = [];
    for (let i = 0; i < 9; i++) {
      const heap = process.memoryUsage().heapUsed;
      const start = performance.now();
      play();
      times.push(((performance.now() - start) * 1000) / frames.length);
      sizes.push((process.memoryUsage().heapUsed - heap) / frames.length);
    }
    const micros = median(times);
    const bytes = median(sizes);
    console.log(
      `${mode.view.mode} ${mode.view.mode === 'escola' ? mode.view.lesson.def.number : ''}: ${micros.toFixed(2)} µs, ${bytes.toFixed(0)} bytes por quadro`,
    );
    expect(micros).toBeLessThan(50);
    // Um quadro novo por passo passaria de 1.000 bytes; o que sobra são os textos de aviso
    expect(bytes).toBeLessThan(200);
  }
  // O medidor de passadas, com a cópia no fim de cada volta incluída
  const runs = new RunTracker(PATIO, context);
  for (const f of frames) runs.step(f);
  const start = performance.now();
  for (const f of frames) runs.step(f);
  const micros = ((performance.now() - start) * 1000) / frames.length;
  console.log(`passadas: ${micros.toFixed(2)} µs por quadro`);
  expect(micros).toBeLessThan(50);
});
