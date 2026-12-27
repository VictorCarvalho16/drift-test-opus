import { describe, expect, it } from 'vitest';
import { Vector4, type Mesh } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { QUALITY } from '../src/contracts';
import { createCrowd } from '../src/world/crowd';
import { AXIS, BARRIER, distanceToBox, FAROL, KERB } from '../src/world/farol';
import { farolCrowd } from '../src/world/farol-scene';
import { createCloth, MASTS } from '../src/world/seafront';
import type { Stage } from '../src/world/stage';
import { plainSurfaces } from '../src/world/surface';

/** Folga entre a face de fora da barreira e o ponto. */
const behind = (x: number, z: number): number =>
  Math.min(...AXIS.points.map((p) => Math.hypot(p.x - x, p.z - z) - p.width / 2)) - KERB - BARRIER.thick;
const levels = Object.values(QUALITY).map((q) => q.density);
const stage = (quality: Stage['quality']): Stage => ({
  quality,
  weather: 'seco',
  night: false,
  shadow: true,
  surfaces: plainSurfaces(),
  density: QUALITY[quality].density,
  glow: null,
  reflection: null,
  car: uniform(new Vector4(0, 0, 0, 1)),
});

describe('público da orla', () => {
  it.each(levels)('fica atrás da barreira e fora de tudo que é sólido (densidade %s)', (density) => {
    const people = farolCrowd(density);
    expect(people.length).toBeGreaterThan(20);
    for (const p of people) {
      expect(behind(p.x, p.z)).toBeGreaterThan(0.6);
      expect(Math.min(...FAROL.solids.map((b) => distanceToBox(b, p.x, p.z)))).toBeGreaterThan(0.4);
    }
  });
  it('ninguém ocupa o lugar de outra pessoa nem de um mastro', () => {
    const people = farolCrowd(1);
    people.forEach((a, i) => {
      for (const b of people.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.6);
      for (const m of MASTS) expect(Math.hypot(a.x - m.x, a.z - m.z)).toBeGreaterThan(0.45);
    });
  });
  it('é sempre o mesmo, e menor nos níveis mais leves', () => {
    expect(farolCrowd(1)).toEqual(farolCrowd(1));
    const [high, mid, low] = levels.map((d) => farolCrowd(d).length);
    expect(mid).toBeLessThan(high);
    expect(low).toBeLessThan(mid * 0.7);
  });
  it('olha para a pista', () => {
    for (const p of farolCrowd(1)) {
      const step = behind(p.x + Math.sin(p.yaw) * 0.5, p.z + Math.cos(p.yaw) * 0.5);
      expect(step).toBeLessThan(behind(p.x, p.z));
    }
  });
  it('custa até 60 mil triângulos no Alto e 25 mil no Baixo, em malhas que podem ser descartadas', () => {
    const cost = (q: Stage['quality']): number =>
      (createCrowd(farolCrowd(QUALITY[q].density), stage(q)).children as Mesh[]).reduce((sum, m) => {
        expect(m.geometry.boundingSphere!.radius).toBeLessThan(110);
        return sum + m.geometry.index!.count / 3;
      }, 0);
    expect(cost('alto')).toBeLessThan(60_000);
    expect(cost('baixo')).toBeLessThan(25_000);
  });
});

describe('panos ao vento', () => {
  it('mastros ficam atrás da barreira', () => {
    for (const m of MASTS) expect(behind(m.x, m.z)).toBeGreaterThan(0.6);
  });
  it('o canto preso não se move, e o solto balança menos de meio metro', () => {
    const { sway, position } = createCloth(stage('alto')).geometry.attributes;
    let loose = 0;
    for (let i = 0; i < sway.count; i++) {
      const reach = sway.getZ(i);
      expect(reach).toBeGreaterThanOrEqual(0);
      expect(reach).toBeLessThan(0.55);
      if (reach > 0) loose++;
      // Junto ao mastro ou à parede, nada se solta
      if (MASTS.some((m) => Math.hypot(position.getX(i) - m.x, position.getZ(i) - m.z) < 0.02))
        expect(reach).toBe(0);
    }
    expect(loose).toBeGreaterThan(500);
  });
});
