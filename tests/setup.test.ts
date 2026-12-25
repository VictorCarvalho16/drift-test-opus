import { expect, test } from 'vitest';
import { BASE_SETUP, parseSetup, RANGES } from '../src/contracts';

const doc = (params: object): unknown => ({ schema: 2, name: 'Teste', params: { ...BASE_SETUP, ...params } });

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
  ['versão errada', { ...(doc({}) as object), schema: 3 }],
  ['nulo', null],
])('recusa %s', (_n, d) => {
  expect(parseSetup(d)).toBeNull();
});

test('ajuste salvo na Fase 1 (versão 1) abre com os parâmetros novos de fábrica', () => {
  const added = /^(toe|pressure|rideHeight|gear\d)/;
  const old = Object.fromEntries(
    Object.entries({ ...BASE_SETUP, powerCv: 350 }).filter(([id]) => !added.test(id)),
  );
  expect(Object.keys(old)).toHaveLength(20);
  const r = parseSetup({ schema: 1, name: 'Antigo', params: old });
  expect(r?.schema).toBe(2);
  expect(r?.params).toEqual({ ...BASE_SETUP, powerCv: 350 });
  // Versão 1 com lixo continua recusada
  expect(parseSetup({ schema: 1, name: 'Antigo', params: { ...old, foguete: 1 } })).toBeNull();
  expect(parseSetup({ schema: 1, name: 'Antigo', params: null })).toBeNull();
});
