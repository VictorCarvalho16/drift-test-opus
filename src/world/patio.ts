import type { BoxDef, TrackDef } from '../contracts';

/** Pátio da Salina: antigo terminal de sal, 240 × 180 m. +X é a esquerda de quem larga, +Z é a frente. */
export const HALF_X = 120;
export const HALF_Z = 90;
const T = 0.6;

const walls: BoxDef[] = [
  { x: 0, z: HALF_Z, w: HALF_X * 2, d: T, h: 1, heading: 0, kind: 'wall' },
  { x: 0, z: -HALF_Z, w: HALF_X * 2, d: T, h: 1, heading: 0, kind: 'wall' },
  { x: HALF_X, z: 0, w: T, d: HALF_Z * 2, h: 1, heading: 0, kind: 'wall' },
  { x: -HALF_X, z: 0, w: T, d: HALF_Z * 2, h: 1, heading: 0, kind: 'wall' },
];
const ring = (x: number, z: number, r: number, n: number): { x: number; z: number }[] =>
  Array.from({ length: n }, (_, i) => ({
    x: x + Math.cos((i / n) * Math.PI * 2) * r,
    z: z + Math.sin((i / n) * Math.PI * 2) * r,
  }));

export const CIRCLE = { x: 55, z: 12, inner: 11, outer: 19 };
/** Oito: dois pontos de giro a 46 m um do outro, para caber uma volta de 16 m de raio em cada um. */
export const EIGHT = [
  { x: -55, z: -11 },
  { x: -55, z: 35 },
];

export const PATIO: TrackDef = {
  id: 'patio-da-salina',
  name: 'Pátio da Salina',
  spawn: { x: 0, z: -72, heading: 0 },
  solids: walls,
  circles: [CIRCLE],
  cones: [
    ...ring(CIRCLE.x, CIRCLE.z, 2.2, 6),
    ...EIGHT.flatMap((p) => ring(p.x, p.z, 0.9, 4)),
    ...Array.from({ length: 6 }, (_, i) => ({ x: i % 2 === 0 ? 7 : -7, z: -40 + i * 18 })),
  ],
};
