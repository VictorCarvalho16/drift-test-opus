import { describe, expect, test } from 'vitest';
import { Onset } from '../src/audio/sound';
import { createSnapshot, QUALITY, shadowLevel, smokeLevel } from '../src/contracts';
import { contactPoint, emission, Smoke, SMOKE, sparkCount } from '../src/render/effects';

describe('fumaça e borrifo (PJ-09)', () => {
  const wheel = (load: number) => ({
    ...createSnapshot().wheels[2],
    contact: true,
    peakUse: 2,
    slipSpeed: 8,
    load,
  });
  test('a roda com mais carga solta mais; no ar, nada', () => {
    expect(emission(wheel(4500), 15, false)).toBeGreaterThan(emission(wheel(2000), 15, false));
    expect(emission({ ...wheel(4500), contact: false }, 15, true)).toBe(0);
  });
});

describe('níveis de fumaça e sombra', () => {
  const alive = (level: keyof typeof SMOKE): number => {
    const smoke = new Smoke(level, false);
    const s = createSnapshot();
    s.speed = 15;
    for (const w of s.wheels) Object.assign(w, { contact: true, peakUse: 3, slipSpeed: 12, load: 4000 });
    for (let i = 0; i < 180; i++) smoke.update(s, 1 / 60);
    const size = smoke.mesh.visible ? smoke['place'] : null;
    let area = 0;
    if (size) for (let i = 0; i < size.count; i++) area += size.getW(i) ** 2;
    smoke.dispose();
    return area;
  };
  test('cada nível pinta bem menos tela que o anterior, e desligada não pinta nada', () => {
    const [alta, media, baixa] = [alive('alta'), alive('media'), alive('baixa')];
    expect(media).toBeLessThan(alta * 0.75);
    expect(baixa).toBeLessThan(media * 0.3);
    expect(alive('desligada')).toBe(0);
  });
  test('automática segue a qualidade; no celular a fumaça é a baixa', () => {
    expect(smokeLevel('auto', 'alto', false)).toBe(QUALITY.alto.smoke);
    expect(smokeLevel('auto', 'medio', true)).toBe('baixa');
    expect(smokeLevel('alta', 'medio', true)).toBe('alta');
    expect(shadowLevel('auto', 'medio')).toBe('media');
    expect(shadowLevel('desligada', 'alto')).toBe('desligada');
  });
});

describe('contatos (PJ-10)', () => {
  const wall = [{ x: 2, z: 0, w: 1, d: 20, h: 1, heading: 0, kind: 'wall' as const }];
  test('passar rente não dispara nada', () => {
    expect(sparkCount(0, 0, 1 / 60)).toBe(0);
  });
  test('raspão solta um fio; batida, uma rajada maior', () => {
    expect(sparkCount(8, 0, 1 / 60)).toBeGreaterThan(1);
    expect(sparkCount(0, 8, 1 / 60)).toBeGreaterThan(10 * sparkCount(8, 0, 1 / 60));
  });
  test('o ponto de contato fica no lado do carro que encosta', () => {
    const s = createSnapshot();
    const p = contactPoint(wall, s)!;
    expect(p.x).toBeCloseTo(0.9);
    expect(p.z).toBeCloseTo(0);
    s.position.x = -10;
    expect(contactPoint(wall, s)).toBeNull();
  });
});

describe('som do começo da derrapagem (PJ-08)', () => {
  test('reforça só a saída da aderência, e não o drift sustentado', () => {
    const onset = new Onset();
    const dt = 1 / 60;
    expect(onset.step(0, dt)).toBe(0);
    expect(onset.step(0.5, dt)).toBe(1);
    let last = 1;
    for (let i = 0; i < 60; i++) last = onset.step(0.5, dt);
    expect(last).toBe(0);
    // Um instante preso no meio do drift não conta como novo começo
    onset.step(0, dt);
    expect(onset.step(0.5, dt)).toBe(0);
  });
});
