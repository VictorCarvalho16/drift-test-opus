import { expect, test } from 'vitest';
import { BASE_SETUP, parseSetup, RANGES } from '../src/contracts';

const doc = (params: object): unknown => ({ schema: 1, name: 'Teste', params: { ...BASE_SETUP, ...params } });

test('preset base está dentro das faixas e passa sem mudança', () => {
  expect(parseSetup(doc({}))?.params).toEqual(BASE_SETUP);
});
test('valores fora da faixa são limitados', () => {
  const p = parseSetup(doc({ powerCv: 9999, camberFrontDeg: -40 }))!.params;
  expect(p.powerCv).toBe(RANGES.powerCv[1]);
  expect(p.camberFrontDeg).toBe(RANGES.camberFrontDeg[0]);
});
test.each([
  ['texto no lugar de número', doc({ powerCv: '300' })],
  ['NaN', doc({ massKg: NaN })],
  ['infinito', doc({ massKg: Infinity })],
  ['opção inexistente', doc({ diff: 'magico' })],
  ['campo desconhecido', doc({ foguete: 1 })],
  ['versão errada', { ...(doc({}) as object), schema: 2 }],
  ['nulo', null],
])('recusa %s', (_n, d) => {
  expect(parseSetup(d)).toBeNull();
});
