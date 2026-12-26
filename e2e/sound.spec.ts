import { expect, test } from '@playwright/test';

interface Loop {
  rpm: number;
  on: boolean;
  samples: number[];
}
let loops: Loop[] = [];
let rate = 0;
let hits: Record<string, number[]> = {};
let surfaces: Record<string, number[]> = {};

test.describe.configure({ mode: 'serial' });
// Lê os trechos como o navegador os decodificou, que é o que o jogador ouve
test('as gravações do motor e das batidas carregam', async ({ page }) => {
  await page.goto('/?w=320&h=180');
  await page.waitForFunction('globalThis.__jogo?.som()', null, { timeout: 60_000 });
  const bank = await page.evaluate(() => {
    const b = (
      globalThis as unknown as {
        __jogo: {
          som(): {
            rate: number;
            on: Loop[];
            off: Loop[];
            hits: Record<string, number[]>;
            surfaces: Record<string, number[]>;
          };
        };
      }
    ).__jogo.som();
    const plain = (l: Loop): Loop => ({ rpm: l.rpm, on: l.on, samples: Array.from(l.samples) });
    return {
      rate: b.rate,
      loops: [...b.on, ...b.off].map(plain),
      hits: Object.fromEntries(Object.entries(b.hits).map(([k, v]) => [k, Array.from(v)])),
      surfaces: Object.fromEntries(Object.entries(b.surfaces).map(([k, v]) => [k, Array.from(v)])),
    };
  });
  ({ rate, loops, hits, surfaces } = bank);
  expect(loops.filter((l) => l.on).length).toBeGreaterThan(10);
  expect(loops.filter((l) => !l.on).length).toBeGreaterThan(8);
});

/** Força de uma ordem do motor: 1 = uma vez por volta. */
function order(l: Loop, n: number): number {
  const w = (2 * Math.PI * n * l.rpm) / 60 / rate;
  let re = 0;
  let im = 0;
  l.samples.forEach((x, i) => {
    re += x * Math.cos(w * i);
    im += x * Math.sin(w * i);
  });
  return Math.hypot(re, im) / l.samples.length;
}

test('nota principal é a 3ª ordem (3 explosões por volta), não a 2ª de um 4 cilindros', () => {
  for (const l of loops) {
    const name = `${l.rpm} rpm, ${l.on ? 'com' : 'sem'} acelerador`;
    expect(order(l, 3), name).toBeGreaterThan(order(l, 2) * 1.2);
    // Se a ordem 1,5 passar da 3ª, o motor soa como um 3 cilindros
    expect(order(l, 3), name).toBeGreaterThan(order(l, 1.5) * 1.5);
  }
});

test('trechos emendam sem estalo e sem saturar', () => {
  for (const { samples: x, rpm } of loops) {
    let step = 0;
    let top = 0;
    for (let j = 1; j < x.length; j++) {
      step = Math.max(step, Math.abs(x[j] - x[j - 1]));
      top = Math.max(top, Math.abs(x[j]));
    }
    expect(Math.abs(x[0] - x[x.length - 1]), `${rpm}`).toBeLessThanOrEqual(step);
    expect(top).toBeGreaterThan(0.2);
    expect(top).toBeLessThan(1.05);
  }
});

test('encorpado: em alto-falante de celular, o grosso do som com acelerador fica abaixo de 1 kHz', () => {
  for (const l of loops.filter((x) => x.on)) {
    let low = 0;
    let high = 0;
    for (let n = 1.5; (n * l.rpm) / 60 < 4000; n += 1.5) {
      const f = (n * l.rpm) / 60;
      // O alto-falante do celular quase não toca abaixo de 420 Hz
      const power = order(l, n) ** 2 / (1 + (420 / f) ** 6);
      if (f < 1000) low += power;
      else high += power;
    }
    expect(low, `${l.rpm} rpm`).toBeGreaterThan(high * 2);
  }
});

test('giro baixo: marcha lenta gravada, volume que não afunda na subida e ciclos variados', () => {
  /** Nível em alto-falante pequeno, em dB: quase nada abaixo de 250 Hz. */
  const level = (l: Loop): number => {
    let power = 0;
    for (let n = 1.5; (n * l.rpm) / 60 < 4000; n += 1.5)
      power += order(l, n) ** 2 / (1 + (250 / ((n * l.rpm) / 60)) ** 6);
    return 10 * Math.log10(power);
  };
  /** Quantos ciclos do motor diferem entre si: poucos soam como máquina batendo. */
  const variety = (l: Loop): number => {
    const size = Math.round((rate * 120) / l.rpm);
    const kept: number[][] = [];
    for (let at = 0; at + size <= l.samples.length; at += size) {
      const c = l.samples.slice(at, at + size);
      const norm = Math.hypot(...c);
      const unit = c.map((x) => x / norm);
      if (kept.every((k) => k.reduce((sum, x, i) => sum + x * unit[i], 0) < 0.995)) kept.push(unit);
    }
    return kept.length;
  };
  for (const on of [true, false]) {
    const low = loops.filter((l) => l.on === on && l.rpm < 3500);
    // A marcha lenta do jogo é 900 rpm: tocar um trecho mais rápido desacelerado engrossa e borra o som
    expect(low[0].rpm).toBeLessThan(1000);
    low.forEach((l, i) => {
      const name = `${l.rpm} rpm, ${on ? 'com' : 'sem'} acelerador`;
      expect(variety(l), name).toBeGreaterThanOrEqual(8);
      if (i) expect(level(l), name).toBeGreaterThan(level(low[i - 1]) - 2);
    });
  }
});

test('batidas começam na hora, sem silêncio antes', () => {
  expect(Object.keys(hits).sort()).toEqual(['cone', 'crash', 'debris', 'metalA', 'metalB', 'thump']);
  for (const [name, x] of Object.entries(hits)) {
    const top = Math.max(...x.map(Math.abs));
    expect(top, name).toBeGreaterThan(0.5);
    expect(x.findIndex((v) => Math.abs(v) > top * 0.25) / rate, name).toBeLessThan(0.06);
  }
});

test('pneu no seco e no molhado: volume constante e sem emenda audível', () => {
  expect(Object.keys(surfaces).sort()).toEqual(['squeal', 'water']);
  for (const [name, x] of Object.entries(surfaces)) {
    const size = Math.round(rate / 5);
    const level = (from: number): number => {
      let sum = 0;
      for (let i = 0; i < size; i++) sum += x[(from + i) % x.length] ** 2;
      return Math.sqrt(sum / size);
    };
    // A última janela atravessa a emenda
    const levels = Array.from({ length: Math.floor(x.length / size) }, (_, i) => level(i * size));
    levels.push(level(x.length - size / 2));
    expect(Math.min(...levels), name).toBeGreaterThan(0.7 * Math.max(...levels));
    let step = 0;
    for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
    expect(Math.abs(x[0] - x[x.length - 1]), name).toBeLessThanOrEqual(step);
  }
});
