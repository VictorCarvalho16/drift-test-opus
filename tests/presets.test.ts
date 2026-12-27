import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, BASE_SETUP, parseSetup, type SetupParams } from '../src/contracts';
import { SETUP_PRESETS } from '../src/sim';
import { initPhysics, keyboardPilot } from './helpers/drive';
import { circle, driftCircle, throttleToSlide } from './helpers/maneuvers';

beforeAll(initPhysics);
const byId = (id: string) => SETUP_PRESETS.find((p) => p.id === id)!;

test('todos dentro das faixas, com nomes e textos próprios', () => {
  for (const p of SETUP_PRESETS)
    expect(parseSetup({ schema: 2, name: p.name, params: p.params })?.params).toEqual(p.params);
  for (const key of ['id', 'name', 'purpose'] as const)
    expect(new Set(SETUP_PRESETS.map((p) => p[key])).size).toBe(SETUP_PRESETS.length);
  expect(byId('equilibrado').params).toEqual(BASE_SETUP);
});

describe('sustentam o drift no piso para o qual foram feitos', () => {
  test.each(SETUP_PRESETS.filter((p) => p.id !== 'mal-ajustado').map((p) => [p.name, p] as const))(
    '%s',
    (_name, { params, weather }) => {
      for (const assist of [ASSIST_PRESETS.iniciante, ASSIST_PRESETS.intermediario]) {
        const r = keyboardPilot({ setup: params, weather, assist });
        expect(r.spun).toBe(false);
        // São 12 s de drift menos os 2 primeiros; a troca de fase cai em até um décimo antes ou depois
        expect(r.holdSeconds).toBeGreaterThan(9.9);
        expect(r.inBand).toBeGreaterThan(0.95);
      }
      // E sem assistência nenhuma, com o piloto de círculo
      expect(driftCircle({ p: params, weather }).held).toBe(true);
    },
  );
});

describe('Mal ajustado', () => {
  const bad = byId('mal-ajustado').params;
  /** Em quantas de 6 tentativas o piloto do círculo segura 30° em raios curtos. */
  const holds = (p: SetupParams): number =>
    [16, 18].flatMap((R) => [0.98, 1, 1.02].map((scale) => driftCircle({ p, scale }, R).held)).filter(Boolean)
      .length;
  test('o piloto do círculo segura raios de 16 e 18 m no Equilibrado e nunca com ele; as barras consertam', () => {
    expect(holds(BASE_SETUP)).toBe(6);
    expect(holds(bad)).toBe(0);
    expect(holds({ ...bad, arbFront: 0, arbRear: 800 })).toBe(6);
  });
  test('sai de frente pelo menos o dobro perto do limite, e a traseira não solta com o acelerador', () => {
    expect(circle({ p: bad }, 0.82).understeer).toBeGreaterThan(2 * circle({}, 0.82).understeer);
    expect(throttleToSlide({ p: bad })).toBeGreaterThan(1);
    expect(throttleToSlide()).toBeLessThan(1);
  });
});
