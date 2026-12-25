import { describe, expect, test } from 'vitest';
import { BASE_SETUP, RANGES, type ParamId, type SetupParams } from '../src/contracts';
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
