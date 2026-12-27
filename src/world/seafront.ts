import * as T from 'three/webgpu';
import type { Person } from './crowd';
import { groundFloor } from './facades';
import { AXIS, BARRIER, BUILDINGS, distanceToBox, FAROL, KERB, LIGHTHOUSE } from './farol';
import { frame, seeded, type Point } from './kit';
import { at, sideways } from './route';
import { SECTORS } from './sectors';
import { passes, type Stage } from './stage';
import { isSeaside } from './street';
import { Cloth } from './wind';

const EDGE = KERB + BARRIER.thick;
/** Do eixo da pista até a face de fora da barreira, mais o que a pessoa deve guardar dela. */
const STAND_OFF = 0.7;
const rgb = (hex: string): number[] => new T.Color(hex).toArray();

interface Spot {
  x: number;
  z: number;
}
/** O que já ocupa o calçadão, com o raio que cada coisa pede. */
export interface Taken extends Spot {
  r: number;
}

/** Mastros: entre um poste e outro na orla, e três altos na pracinha do farol. */
interface Mast extends Spot {
  height: number;
  size: [number, number];
  design: number;
}
export const MASTS: Mast[] = [
  ...[-26, 0, 26, 52, 78, 104, 130].map((s, i) => {
    const p = at(AXIS, s);
    return {
      ...sideways(p, -(p.width / 2 + EDGE + 1.1)),
      height: 6.4,
      size: [2, 1.25] as [number, number],
      design: i % 4,
    };
  }),
  ...[0, 1, 2].map((i) => ({
    x: LIGHTHOUSE.x + 7 + i * 1.2,
    z: LIGHTHOUSE.z - 8 + i * 3,
    height: 10,
    size: [3, 1.8] as [number, number],
    design: i,
  })),
];

const TEAL = rgb('#1f8f8f');
const CREAM = rgb('#f3ead8');
const CORAL = rgb('#c9502a');
const DARK = rgb('#22262a');
/** Desenhos inventados, sem bandeira de lugar nenhum: faixas, quartos e quadriculado de corrida. */
const DESIGNS: ((u: number, v: number) => number[])[] = [
  (_, v) => (v < 0.5 ? TEAL : CREAM),
  (u) => (u < 0.3 ? CORAL : CREAM),
  (u, v) => ((Math.floor(u * 5) + Math.floor(v * 4)) % 2 ? DARK : CREAM),
  (u, v) => (u < 0.5 === v < 0.5 ? TEAL : CORAL),
];
const STILL = [0, 0, 0, 0];

function flags(c: Cloth): void {
  const metal = { tone: rgb('#a9aeae'), sway: STILL };
  for (const f of MASTS) {
    const to = frame(f.x, f.z, 0);
    c.box(to, [-0.045, 0.045], [0, f.height], [-0.045, 0.045], metal);
    c.box(to, [-0.16, 0.16], [0, 0.16], [-0.16, 0.16], metal);
    c.flag(f.x, f.height - 0.1, f.z, f.size, DESIGNS[f.design]);
  }
}

/** Toldos listrados: a lona fica firme na armação e só a saia balança. */
function awnings(c: Cloth): void {
  for (const b of BUILDINGS) {
    const { awning } = SECTORS[b.sector];
    if (!awning || b.family === 'apartamentos') continue;
    const to = frame(b.x, b.z, b.heading);
    const ground = groundFloor(b.family);
    const face = (b.w / 2) * b.front;
    const stripes = awning[Math.floor(b.seed * 97) % awning.length].map(rgb);
    const n = Math.round((b.d - 0.6) / 0.8);
    const w = (b.d - 0.6) / n;
    const [high, low, skirt, out] = [ground - 0.35, ground - 1.05, ground - 1.4, face + 1.9 * b.front];
    // Direção para fora da fachada
    const nx = Math.cos(b.heading) * b.front;
    const nz = -Math.sin(b.heading) * b.front;
    const both = (p: readonly [Point, Point, Point, Point], tone: number[], sway: number[]): void => {
      // Da parede para a rua o sentido dos cantos muda com o lado: o material vê as duas faces
      c.pane(b.front === 1 ? p : [p[1], p[0], p[3], p[2]], tone, sway);
    };
    for (let i = 0; i < n; i++) {
      const z = -b.d / 2 + 0.3 + i * w;
      const tone = stripes[i % 2];
      both([to(out, low, z + w), to(out, low, z), to(face, high, z), to(face, high, z + w)], tone, STILL);
      const loose = (along: number): number[] => [nx, nz, 0.15, b.seed * 40 + along * 1.5];
      const [a, e] = b.front === 1 ? [z + w, z] : [z, z + w];
      both([to(out, skirt, z + w), to(out, skirt, z), to(out, low, z), to(out, low, z + w)], tone, [
        ...loose(a),
        ...loose(e),
        ...STILL,
        ...STILL,
      ]);
    }
  }
}

/** Bandeiras e toldos numa malha só. No Baixo ficam as bandeiras; a loja usa marquise. */
export function createCloth(stage: Stage): T.Mesh {
  const c = new Cloth();
  flags(c);
  if (stage.quality !== 'baixo') awnings(c);
  return passes(c.mesh(stage), { shadow: true, reflection: true });
}

/**
 * Lugares do público, sempre os mesmos para a mesma densidade: grupos no calçadão, mais cheio nas curvas,
 * e na pracinha do farol. Todo mundo atrás da barreira e longe do que já está ali.
 */
export function crowdSpots(density: number, taken: readonly Taken[]): Person[] {
  const rnd = seeded(5150);
  const out: Person[] = [];
  const busy: Taken[] = [...taken, ...MASTS.map((m) => ({ x: m.x, z: m.z, r: 0.5 }))];
  const free = ({ x, z }: Spot): boolean =>
    busy.every((b) => Math.hypot(b.x - x, b.z - z) > b.r) &&
    AXIS.points.every((p) => Math.hypot(p.x - x, p.z - z) > p.width / 2 + EDGE + STAND_OFF) &&
    FAROL.solids.every((b) => distanceToBox(b, x, z) > 0.45);
  const add = (c: Spot, yaw: number): void => {
    if (!free(c)) return;
    out.push({ ...c, yaw: yaw + (rnd() - 0.5) * 0.5 });
    busy.push({ ...c, r: 0.62 });
  };
  const gap = 5.5 / density;
  for (let s = -38; s < 234; s += gap * (0.6 + rnd() * 0.8)) {
    if (!isSeaside((s + AXIS.length) % AXIS.length)) continue;
    const bend = at(AXIS, s).curve !== 0;
    const n = 1 + Math.floor(rnd() * (bend ? 4 : 2.6));
    const row = 0.9 + rnd() * (bend ? 0.8 : 2.6);
    for (let i = 0; i < n; i++) {
      const p = at(AXIS, s + i * 0.72);
      add(sideways(p, -(p.width / 2 + EDGE + row + rnd() * 0.5)), p.heading + Math.PI / 2);
    }
  }
  for (let i = 0; i < Math.round(16 * density); i++) {
    const a = rnd() * Math.PI * 2;
    const r = 6 + rnd() * 9;
    const c = { x: LIGHTHOUSE.x + Math.sin(a) * r, z: LIGHTHOUSE.z + Math.cos(a) * r };
    const near = AXIS.points.reduce((m, p) =>
      Math.hypot(p.x - c.x, p.z - c.z) < Math.hypot(m.x - c.x, m.z - c.z) ? p : m,
    );
    add(c, Math.atan2(near.x - c.x, near.z - c.z));
  }
  return out;
}
