import { describe, expect, test } from 'vitest';
import { frameStats, quantile } from '../src/app/benchmark';
import { decode, defaults, encode, exportSetup, importSetup } from '../src/app/storage';
import { BASE_SETUP, RANGES } from '../src/contracts';
import { assignKey, DEFAULT_BINDINGS, ownerOf, unbound } from '../src/input';
import { allowedKey } from '../src/input/bindings';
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
  test('dados da Fase 1, sem versão, continuam valendo', () => {
    // Parâmetros que a versão 1 não tinha
    const later = /^(toe|pressure|rideHeight|gear)/;
    const params = Object.fromEntries(Object.entries(BASE_SETUP).filter(([k]) => !later.test(k)));
    const old = {
      setup: {
        schema: 1,
        name: 'Meu ajuste',
        params: { ...params, powerCv: 420, camberFrontDeg: -6, diff: 'welded' },
      },
      previous: null,
      assists: { ...defaults().assists, abs: false },
      options: { quality: 'baixo', backend: 'webgl', volume: 0.3, calm: true, hudScale: 120 },
    };
    const r = decode(JSON.stringify(old));
    expect(r.setup).toEqual({ ...BASE_SETUP, powerCv: 420, camberFrontDeg: -6, diff: 'welded' });
    expect(r.assists.abs).toBe(false);
    expect(r.options).toEqual({ ...defaults().options, ...old.options });
    expect(r.bindings).toEqual(DEFAULT_BINDINGS);
    expect([r.garage, r.school, r.best]).toEqual([[], [], {}]);
  });
  test('uma parte estragada não leva as outras', () => {
    const s = defaults();
    s.school = [1, 2];
    s.garage = [{ schema: 3, name: 'Chuva', params: { ...BASE_SETUP, powerCv: 220 } }];
    const raw = JSON.parse(encode(s));
    raw.garage.push({ schema: 3, name: 'quebrado' }, 7);
    raw.bindings = { throttle: ['KeyI'], brake: ['KeyI'], pause: [], left: 'x' };
    raw.place = { mode: 'corrida' };
    const r = decode(JSON.stringify(raw));
    expect(r.garage).toEqual(s.garage);
    expect(r.school).toEqual([1, 2]);
    expect(r.place).toEqual(defaults().place);
    // Uma tecla não fica com duas ações, e Esc sempre pausa
    expect(r.bindings.throttle).toEqual(['KeyI']);
    expect(r.bindings.brake).toEqual([]);
    expect(r.bindings.left).toEqual(DEFAULT_BINDINGS.left);
    expect(r.bindings.pause).toEqual(['Escape']);
  });
});

describe('importar e exportar', () => {
  test('ida e volta', () => {
    const params = { ...BASE_SETUP, powerCv: 333, diff: 'open' as const };
    const r = importSetup(exportSetup('Meu "drift" ç', params));
    expect(r).toEqual({ ok: true, doc: { schema: 3, name: 'Meu "drift" ç', params }, clamped: 0 });
  });
  test.each(['', '   ', '{', '[]', '3', '{"schema":2}', '{"schema":2,"name":"x","params":{"powerCv":"a"}}'])(
    'recusa %s e diz que nada mudou',
    (text) => {
      const r = importSetup(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/Nada mudou/);
    },
  );
  test('valor fora da faixa vai para o limite, e o total é avisado', () => {
    const r = importSetup(exportSetup('Forte', { ...BASE_SETUP, powerCv: 5000, pressureFront: 1 }));
    expect(r.ok && r.clamped).toBe(2);
    expect(r.ok && r.doc.params.powerCv).toBe(RANGES.powerCv[1]);
  });
});

describe('teclas', () => {
  const B = DEFAULT_BINDINGS;
  test('tecla livre entra no lugar pedido', () => {
    const r = assignKey(B, 'throttle', 0, 'KeyI');
    expect(r.throttle).toEqual(['KeyI', 'ArrowUp']);
    expect(B.throttle).toEqual(['KeyW', 'ArrowUp']);
  });
  test('tecla de outra ação: as duas trocam, e ninguém fica sem tecla', () => {
    expect(ownerOf(B, 'KeyR', 'camera')).toBe('reset');
    const r = assignKey(B, 'camera', 0, 'KeyR');
    expect([r.camera, r.reset]).toEqual([['KeyR'], ['KeyC']]);
    expect(unbound(r)).toEqual([]);
  });
  test('em um lugar vazio, a dona perde a tecla e isso aparece', () => {
    const r = assignKey(B, 'camera', 1, 'KeyR');
    expect(r.camera).toEqual(['KeyC', 'KeyR']);
    expect(unbound(r)).toEqual(['reset']);
  });
  test('Esc nunca sai da pausa, e teclas do sistema não entram', () => {
    expect(assignKey(B, 'pause', 0, 'KeyI').pause).toEqual(['KeyI', 'Escape']);
    for (const c of ['Escape', 'ControlLeft', 'F5', 'Tab', 'MetaLeft', '']) expect(allowedKey(c)).toBe(false);
    for (const c of ['KeyI', 'Space', 'Numpad4', 'Semicolon']) expect(allowedKey(c)).toBe(true);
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

test('p95 deixa de fora só os 5% mais lentos', () => {
  const ms = Array.from({ length: 100 }, (_, i) => 100 - i);
  expect(quantile(ms, 0.95)).toBe(96);
  expect(quantile(ms, 0.5)).toBe(51);
  expect(quantile([], 0.95)).toBe(0);
});
