import type { BoxDef, TrackDef } from '../contracts';
import { at, buildAxis, sideways, type AxisPoint, type Bend } from './route';
import { sectorAt, type Sector } from './sectors';

/**
 * Volta do Farol Velho: orla, cabo do farol e quadras do porto.
 * +X é a esquerda de quem larga, +Z é a frente; o mar fica em -X.
 */
const BENDS: Bend[] = [
  { name: 'Volta do Cais', x: -50, z: -122, r: 20, width: 13 },
  { name: 'Curva da Orla', x: -50, z: 45, r: 36, width: 12.5 },
  { name: 'Cotovelo do Farol', x: -112, z: 112, r: 24, width: 13.5 },
  { name: 'Beco das Redes', x: 0, z: 116, r: 22, width: 12 },
  { name: 'Gancho do Mercado', x: 44, z: 192, r: 16, width: 13 },
  { name: 'Esquina do Sobrado', x: 74, z: 62, r: 24, width: 12.5 },
  { name: 'Largo da Alfândega', x: 146, z: 8, r: 20, width: 13 },
  { name: 'Curva do Trapiche', x: 72, z: -114, r: 26, width: 12.5 },
];
export const AXIS = buildAxis(BENDS, 14, 3);

/** Meio-fio pintado entre a largura útil e a barreira. */
export const KERB = 0.6;
export const BARRIER = { thick: 0.5, height: 0.9 } as const;
export const LIGHTHOUSE = { x: -64, z: 89 };

/** Linha da costa: a terra fica à direita (+X) desta sequência. */
export const COAST: [number, number][] = [
  [-66, -620],
  [-66, -150],
  [-66, 0],
  [-72, 40],
  [-98, 66],
  [-126, 90],
  [-133, 116],
  [-118, 138],
  [-84, 143],
  [-58, 152],
  [-56, 200],
  [-60, 620],
];
const coastX = (z: number): number => {
  const k = COAST.findIndex(([, cz]) => cz >= z);
  if (k <= 0) return COAST[0][0];
  const [x0, z0] = COAST[k - 1];
  const [x1, z1] = COAST[k];
  return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
};

export type BarrierStyle = 'concreto' | 'guardrail';
export interface Barrier extends BoxDef {
  style: BarrierStyle;
  /** Distância da largada no meio da peça, e o lado: 1 = esquerda. */
  s: number;
  side: 1 | -1;
}

/** Barreiras dos dois lados: uma peça por trecho de arco e peças longas nas retas, todas sobrepostas. */
function barriers(): Barrier[] {
  const { points, length } = AXIS;
  const out: Barrier[] = [];
  for (const side of [1, -1] as const) {
    let i = 0;
    while (i < points.length) {
      let j = i + 1;
      if (points[i].curve === 0)
        while (j < points.length && points[j].curve === 0 && points[j].s - points[i].s < 15) j++;
      const edge = (p: AxisPoint): { x: number; z: number } =>
        sideways(p, side * (p.width / 2 + KERB + BARRIER.thick / 2));
      const a = edge(points[i]);
      const b = edge(points[j % points.length]);
      const s = (points[i].s + (j < points.length ? points[j].s : length)) / 2;
      const seaside = side < 0 && (s < 235 || s > length - 40);
      out.push({
        x: (a.x + b.x) / 2,
        z: (a.z + b.z) / 2,
        w: BARRIER.thick,
        d: Math.hypot(b.x - a.x, b.z - a.z) + 0.4,
        h: BARRIER.height,
        heading: Math.atan2(b.x - a.x, b.z - a.z),
        kind: 'wall',
        style: seaside ? 'guardrail' : 'concreto',
        s,
        side,
      });
      i = j;
    }
  }
  return out;
}
export const BARRIERS = barriers();

/** Famílias de fachada: sobrado antigo, comércio com letreiro e prédio de apartamentos. */
export type Family = 'sobrado' | 'comercio' | 'apartamentos';
export interface Building extends BoxDef {
  family: Family;
  /** 0 a 1, para cor e janelas. */
  seed: number;
  /** Direção da rua, vista do centro do prédio: a fachada principal olha para lá. */
  front: 1 | -1;
  sector: Sector;
}

const local = (b: BoxDef, x: number, z: number): [number, number] => {
  const dx = x - b.x;
  const dz = z - b.z;
  const c = Math.cos(b.heading);
  const s = Math.sin(b.heading);
  return [dx * c - dz * s, dx * s + dz * c];
};
/** Distância de um ponto até a caixa, no plano; zero dentro dela. */
export function distanceToBox(b: BoxDef, x: number, z: number): number {
  const [u, v] = local(b, x, z);
  return Math.hypot(Math.max(0, Math.abs(u) - b.w / 2), Math.max(0, Math.abs(v) - b.d / 2));
}
const outline = (b: BoxDef): [number, number][] =>
  [-0.5, -0.25, 0, 0.25, 0.5].flatMap((u) =>
    [-0.5, -0.25, 0, 0.25, 0.5].map((v): [number, number] => {
      const c = Math.cos(b.heading);
      const s = Math.sin(b.heading);
      return [b.x + u * b.w * c + v * b.d * s, b.z - u * b.w * s + v * b.d * c];
    }),
  );
const touching = (a: BoxDef, b: BoxDef): boolean =>
  outline(a).some(([x, z]) => distanceToBox(b, x, z) < 0.05) ||
  outline(b).some(([x, z]) => distanceToBox(a, x, z) < 0.05);

/** Calçada entre a barreira e a fachada. */
export const SIDEWALK = 3.4;

/** Primeira fila de prédios, encostada na calçada. Só entra quem não invade pista, praça ou outro prédio. */
function buildings(): Building[] {
  let seed = 4177;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: Building[] = [];
  const road = AXIS.points.map((p) => ({ x: p.x, z: p.z, r: p.width / 2 + KERB + BARRIER.thick + 2.2 }));
  for (const side of [1, -1] as const) {
    let s = 4;
    while (s < AXIS.length) {
      const kind = rnd();
      const family: Family = kind < 0.42 ? 'sobrado' : kind < 0.74 ? 'comercio' : 'apartamentos';
      const w =
        family === 'sobrado' ? 8 + rnd() * 5 : family === 'comercio' ? 12 + rnd() * 7 : 12 + rnd() * 5;
      const d = 9 + rnd() * 5;
      const floors =
        family === 'sobrado'
          ? 2 + Math.floor(rnd() * 2)
          : family === 'comercio'
            ? 2 + Math.floor(rnd() * 3)
            : 5 + Math.floor(rnd() * 5);
      const p = at(AXIS, s + w / 2);
      const reach = p.width / 2 + KERB + BARRIER.thick + SIDEWALK + d / 2;
      const c = sideways(p, side * reach);
      const b: Building = {
        ...c,
        w: d,
        d: w,
        h: 1 + floors * (family === 'sobrado' ? 3.9 : 3.3),
        heading: p.heading,
        kind: 'building',
        family,
        seed: rnd(),
        front: side === 1 ? -1 : 1,
        sector: sectorAt(s + w / 2),
      };
      const cape = Math.hypot(c.x - LIGHTHOUSE.x, c.z - LIGHTHOUSE.z) < 62;
      const wet = outline(b).some(([x, z]) => x < coastX(z) + 8);
      const blocked = road.some((r) => distanceToBox(b, r.x, r.z) < r.r) || out.some((o) => touching(o, b));
      if (cape || wet || blocked) {
        s += 2;
        continue;
      }
      out.push(b);
      s += w + (rnd() < 0.16 ? 5 : 0.15);
    }
  }
  return out;
}
export const BUILDINGS = buildings();

const plain = ({ x, z, w, d, h, heading, kind }: BoxDef): BoxDef => ({ x, z, w, d, h, heading, kind });
const start = AXIS.points[0];

export const FAROL: TrackDef = {
  id: 'volta-do-farol-velho',
  name: 'Volta do Farol Velho',
  spawn: { x: start.x, z: start.z, heading: start.heading },
  solids: [
    ...BARRIERS.map(plain),
    ...BUILDINGS.map(plain),
    { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, w: 9, d: 9, h: 30, heading: 0, kind: 'building' },
  ],
  cones: [],
  circles: [],
  route: AXIS.points.map(({ x, z, width }) => ({ x, z, width })),
  corners: AXIS.corners,
};
