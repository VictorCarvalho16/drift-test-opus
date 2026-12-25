import { describe, expect, test } from 'vitest';
import { frameStats } from '../src/app/benchmark';
import { decode, defaults, encode } from '../src/app/storage';
import { stickCurve, triggerCurve } from '../src/input/input';

describe('salvamento', () => {
  test('ida e volta', () => {
    const s = defaults();
    s.setup.powerCv = 410;
    s.previous = { ...s.setup, diff: 'open' };
    s.options.volume = 0.2;
    expect(decode(encode(s))).toEqual(s);
  });
  test.each([null, '', '{', '[]', '{"options":1}', 'null'])('%s volta ao padrão', (text) => {
    expect(decode(text)).toEqual(defaults());
  });
  test('ajuste inválido volta ao padrão, mas as opções ficam', () => {
    const s = JSON.parse(encode(defaults()));
    s.setup.params.powerCv = 'muito';
    s.options.volume = 50;
    const r = decode(JSON.stringify(s));
    expect(r.setup).toEqual(defaults().setup);
    expect(r.options.volume).toBe(1);
  });
});

test('analógico: zona morta sem salto, simétrico e com fim de curso', () => {
  expect(stickCurve(0.11)).toBeCloseTo(0);
  expect(stickCurve(0.13)).toBeLessThan(0.01);
  expect(stickCurve(1)).toBe(1);
  expect(stickCurve(-0.6)).toBeCloseTo(-stickCurve(0.6));
  expect(triggerCurve(0.03)).toBe(0);
  expect(triggerCurve(1)).toBe(1);
});

test('1% low é a média dos quadros mais lentos', () => {
  const ms = [...Array<number>(198).fill(10), 40, 60];
  const { avg, low } = frameStats(ms);
  expect(avg).toBeCloseTo((1000 * 200) / (1980 + 100));
  expect(low).toBeCloseTo(20);
});
