import { beforeAll, describe, expect, test } from 'vitest';
import {
  BASE_SETUP,
  createSnapshot,
  neutralInput,
  RANGES,
  type ParamId,
  type SetupParams,
  type Weather,
} from '../src/contracts';
import { SETUP_PRESETS } from '../src/sim';
import {
  BASICS,
  basicStep,
  changesBetween,
  describeSetup,
  isRanged,
  nearestStep,
  PARAMS,
  paramInfo,
} from '../src/ui/setup-info';
import { flat, initPhysics, makeSim } from './helpers/drive';

beforeAll(initPhysics);

const IDS = Object.keys(BASE_SETUP) as ParamId[];
const at = (id: ParamId, v: number): SetupParams => ({ ...BASE_SETUP, [id]: v });

describe('Laboratório avançado', () => {
  test('mostra todos os parâmetros, uma vez cada', () => {
    expect(PARAMS.map((p) => p.id).sort()).toEqual([...IDS].sort());
  });
  test.each(PARAMS.map((p) => [p.id, p] as const))(
    '%s tem texto, valor com unidade e faixa válida',
    (id, p) => {
      for (const t of [p.title, p.phrase, p.feel, p.cost, p.goodText]) expect(t.length).toBeGreaterThan(3);
      expect(p.phrase.length).toBeLessThan(110);
      expect(p.show(BASE_SETUP).length).toBeGreaterThan(0);
      if (!isRanged(id)) return;
      const [lo, hi] = RANGES[id];
      // Os dois limites aparecem diferentes na tela
      expect(p.show(at(id, lo))).not.toBe(p.show(at(id, hi)));
      if (!p.good) return;
      expect(p.good[0]).toBeGreaterThanOrEqual(lo);
      expect(p.good[1]).toBeLessThanOrEqual(hi);
      expect(p.good[0]).toBeLessThan(p.good[1]);
    },
  );
  test('o que muda pouco no jogo é avisado (PHYSICS_SPEC 9.1)', () => {
    for (const id of [
      'casterDeg',
      'toeFrontDeg',
      'toeRearDeg',
      'camberRearDeg',
      'pressureFront',
      'pressureRear',
    ] as ParamId[])
      expect(paramInfo(id).small, id).toBeTruthy();
    for (const id of ['powerCv', 'steerLockDeg', 'diff'] as ParamId[])
      expect(paramInfo(id).small, id).toBeFalsy();
  });
});

describe('Laboratório básico', () => {
  test('cinco controles de cinco posições; a do meio é o ajuste de fábrica', () => {
    expect(BASICS).toHaveLength(5);
    for (const c of BASICS) {
      expect(c.steps).toHaveLength(5);
      expect(basicStep(c, BASE_SETUP), c.id).toBe(3);
      c.steps.forEach((s, i) => {
        const p = { ...BASE_SETUP, ...s };
        expect(basicStep(c, p)).toBe(i + 1);
        expect(nearestStep(c, p)).toBe(i + 1);
        for (const id of c.touches)
          if (isRanged(id)) {
            expect(p[id]).toBeGreaterThanOrEqual(RANGES[id][0]);
            expect(p[id]).toBeLessThanOrEqual(RANGES[id][1]);
          }
      });
    }
  });
  test('os controles não mexem no mesmo parâmetro', () => {
    const all = BASICS.flatMap((c) => c.touches);
    expect(new Set(all).size).toBe(all.length);
  });
  test('ajuste fora das posições cai na mais próxima', () => {
    const c = BASICS.find((b) => b.id === 'potencia')!;
    expect(basicStep(c, at('powerCv', 277))).toBe(0);
    expect(nearestStep(c, at('powerCv', 277))).toBe(3);
  });
});

test('mudanças e resumo do ajuste', () => {
  expect(changesBetween(BASE_SETUP, { ...BASE_SETUP })).toEqual([]);
  expect(describeSetup(BASE_SETUP)).toBe('270 cv · camber −4,0° · Autoblocante (LSD)');
  for (const p of SETUP_PRESETS.filter((x) => x.id !== 'equilibrado'))
    expect(changesBetween(BASE_SETUP, p.params).length, p.name).toBeGreaterThan(0);
  expect(describeSetup({ ...BASE_SETUP, casterDeg: 5 })).toMatch(/mais 1 mudança$/);
});

describe('Aderência traseira no Básico: o texto segue o que a física faz', () => {
  const grip = BASICS.find((c) => c.id === 'aderencia')!;
  /** Acelerador (0 a 1), subindo devagar em curva, que faz as duas rodas de trás escorregarem. */
  const slides = (p: Partial<SetupParams>, weather: Weather): number => {
    const sim = makeSim(p, 9, 2, flat, weather);
    const s = createSnapshot();
    for (let i = 0; i < 960; i++) {
      sim.step({ ...neutralInput(), gear: 2, throttle: i / 960, steer: 0.2 });
      sim.read(s);
      if (i > 60 && s.wheels[2].sliding && s.wheels[3].sliding) return i / 960;
    }
    return 1;
  };
  test('no seco, cada posição solta mais tarde que a anterior, ou igual', () => {
    const at = grip.steps.map((p) => slides(p, 'seco'));
    at.slice(1).forEach((x, i) => expect(x).toBeGreaterThanOrEqual(at[i] - 0.01));
    expect(at[4]).toBeGreaterThan(at[0] + 0.05);
  });
  test('no molhado, a posição 5 solta antes de todas, e há um texto próprio', () => {
    const at = grip.steps.map((p) => slides(p, 'molhado'));
    const others = at.slice(0, 4);
    expect(Math.max(...others) - Math.min(...others)).toBeLessThan(0.08);
    expect(at[4]).toBeLessThan(Math.min(...others) - 0.08);
    expect(grip.wet!.feel).toMatch(/Posição 5.*solta com bem menos acelerador/);
  });
});
