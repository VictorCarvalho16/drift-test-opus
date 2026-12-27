import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { GARAGE_LIMIT, load, ProfileStore } from '../src/app/storage';
import { BASE_SETUP, type SetupDoc } from '../src/contracts';

const setup = (name: string, powerCv = 300): SetupDoc => ({
  name,
  schema: 3,
  params: { ...BASE_SETUP, powerCv },
});

function tab() {
  const state = load();
  const store = new ProfileStore(state);
  return { state, save: () => store.save(state) };
}

describe('perfil compartilhado entre abas', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  test('preserva ajustes, opções independentes, lições e o maior recorde', async () => {
    const a = tab(),
      b = tab();
    a.state.options.showFps = true;
    a.state.garage.push(setup('A'));
    a.state.school.push(1);
    a.state.best.patio = 800;
    await a.save();
    b.state.options.volume = 0.3;
    b.state.garage.push(setup('B'));
    b.state.school.push(2);
    b.state.best.patio = 500;
    await b.save();
    a.state.options.hudScale = 120;
    await a.save();
    expect(load()).toMatchObject({
      garage: [setup('A'), setup('B')],
      school: [1, 2],
      best: { patio: 800 },
      options: { volume: 0.3, showFps: true, hudScale: 120 },
    });
  });

  test('uma aba antiga não restaura um ajuste apagado ao guardar outro', async () => {
    const a = tab();
    a.state.garage.push(setup('A'));
    await a.save();
    const b = tab();
    a.state.garage = [];
    await a.save();
    b.state.garage.push(setup('B'));
    await b.save();
    expect(load().garage).toEqual([setup('B')]);
  });

  test('alterações concorrentes no mesmo nome preservam a primeira e avisam a segunda aba', async () => {
    const a = tab(),
      b = tab();
    a.state.garage.push(setup('A'));
    b.state.garage.push(setup('A', 420));
    await a.save();
    expect(await b.save()).toBe('conflict');
    expect(b.state.garage).toEqual([setup('A')]);
    b.state.garage.push(setup('B', 420));
    expect(await b.save()).toBe('saved');
    expect(load().garage).toEqual([setup('A'), setup('B', 420)]);
  });

  test('não descarta um ajuste de outra aba quando a garagem enche', async () => {
    const a = tab(),
      b = tab();
    a.state.garage = Array.from({ length: GARAGE_LIMIT }, (_, i) => setup(String(i)));
    await a.save();
    b.state.garage.push(setup('Novo'));
    expect(await b.save()).toBe('conflict');
    expect(load().garage).toEqual(a.state.garage);
  });

  test('falha de escrita não confirma a gravação nem impede nova tentativa', async () => {
    const a = tab();
    a.state.garage.push(setup('A'));
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('Cota cheia');
    });
    expect(await a.save()).toBe('failed');
    expect(load().garage).toEqual([]);
    expect(await a.save()).toBe('saved');
    expect(load().garage).toEqual([setup('A')]);
  });
});
