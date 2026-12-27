import * as T from 'three/webgpu';
import { attribute, mx_noise_float, positionWorld } from 'three/tsl';
import { BUILDINGS, distanceToBox } from './farol';
import { frame, Mesher, seeded, type Point } from './kit';
import { bulbs, STREET_POST, type Post } from './props';
import { passes, streetLit, type Stage } from './stage';

/** Marco de cada trecho, atrás da primeira fila de prédios e na direção de quem chega à curva. */
export const LANDMARKS = {
  mercado: { x: 64, z: 226, w: 27, d: 17, heading: Math.atan2(-0.5, -0.865) },
  igreja: { x: 64, z: 25, w: 15, d: 24, heading: Math.atan2(-0.225, 0.974) },
  guindaste: { x: 180, z: -16, w: 20, d: 30, heading: Math.atan2(-0.8, 0.6) },
} as const;

type To = (x: number, y: number, z: number) => Point;
type Paint = { tone: number[]; glow: number[] };
const paint = (hex: string, glow = 0): Paint => ({ tone: new T.Color(hex).toArray(), glow: [glow] });

/** Telhado de quatro águas ou agulha, conforme a altura. */
function spire(m: Mesher, to: To, x: number, z: number, half: number, y: number, h: number, p: Paint): void {
  const top = to(x, y + h, z);
  const c: [number, number][] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  c.forEach(([a, b], i) => {
    const [e, f] = c[(i + 1) % 4];
    m.quad([to(x + a * half, y, z + b * half), to(x + e * half, y, z + f * half), top, top], p);
  });
}
/** Duas águas ao longo de z, com os oitões. */
function gable(
  m: Mesher,
  to: To,
  half: number,
  z: number,
  y: number,
  h: number,
  roof: Paint,
  end: Paint,
): void {
  m.quad([to(half + 0.5, y, z), to(half + 0.5, y, -z), to(0, y + h, -z), to(0, y + h, z)], roof);
  m.quad([to(-half - 0.5, y, -z), to(-half - 0.5, y, z), to(0, y + h, z), to(0, y + h, -z)], roof);
  m.quad([to(-half, y, z), to(half, y, z), to(0, y + h, z), to(0, y + h, z)], end);
  m.quad([to(half, y, -z), to(-half, y, -z), to(0, y + h, -z), to(0, y + h, -z)], end);
}

/** Mercado: galpão ocre e torre do relógio, com mostrador aceso nas quatro faces. */
function market(m: Mesher, to: To): void {
  const wall = paint('#c98a45');
  const cream = paint('#f0dfbd');
  const tile = paint('#8f4630');
  m.box(to, [-13, 13], [0, 8], [-8, 8], wall);
  m.box(to, [-13.4, 13.4], [7.8, 8.3], [-8.4, 8.4], cream);
  for (let x = -11; x <= 11; x += 4.4)
    m.box(to, [x - 1.3, x + 1.3], [4.6, 7], [-8.1, 8.1], paint('#ffd08a', 0.5));
  gable(m, (x, y, z) => to(z, y, -x), 8, 13, 8.3, 3.6, tile, wall);
  // Alta o bastante para passar dos sobrados da frente
  const y0 = 33;
  m.box(to, [-3.2, 3.2], [0, y0], [4, 10.4], wall);
  for (const y of [11.6, 20, y0 - 6, y0]) m.box(to, [-3.6, 3.6], [y, y + 0.5], [3.6, 10.8], cream);
  const face = paint('#fff0c8', 1.5);
  m.box(to, [-2.2, 2.2], [y0 - 5, y0 - 0.6], [3.9, 10.5], face);
  m.box(to, [-3.3, 3.3], [y0 - 5, y0 - 0.6], [5, 9.4], face);
  const hand = paint('#2a211c');
  m.box(to, [-0.15, 0.15], [y0 - 2.8, y0 - 1], [3.8, 10.6], hand);
  m.box(to, [-0.1, 1.3], [y0 - 2.9, y0 - 2.6], [3.8, 10.6], hand);
  spire(m, to, 0, 7.2, 3.8, y0 + 0.5, 7, tile);
}

/** Igreja caiada do centro antigo: duas torres com cúpulas azuis. */
function church(m: Mesher, to: To): void {
  const lime = paint('#efe9da');
  const blue = paint('#2b4f8f');
  const tile = paint('#a3482f');
  m.box(to, [-5.5, 5.5], [0, 12], [-12, 10], lime);
  gable(m, to, 5.5, 10, 12, 4.2, tile, lime);
  m.box(to, [-1.5, 1.5], [0, 4.6], [9.9, 10.15], blue);
  m.box(to, [-1.1, 1.1], [8, 10.6], [9.9, 10.2], paint('#ffd9a0', 1.4));
  for (const x of [-5.4, 5.4]) {
    m.box(to, [x - 2.1, x + 2.1], [0, 21], [7, 11.2], lime);
    for (const y of [12, 17, 21]) m.box(to, [x - 2.4, x + 2.4], [y, y + 0.4], [6.7, 11.5], blue);
    m.box(to, [x - 0.8, x + 0.8], [17.8, 20.4], [6.9, 11.3], paint('#ffcf8a', 1.1));
    m.box(to, [x - 2.2, x + 2.2], [17.8, 20.4], [8.3, 9.9], paint('#ffcf8a', 1.1));
    spire(m, to, x, 9.1, 2.4, 21.4, 5.2, blue);
    m.box(to, [x - 0.08, x + 0.08], [26.4, 28.2], [9.02, 9.18], lime);
    m.box(to, [x - 0.5, x + 0.5], [27.3, 27.46], [9.02, 9.18], lime);
  }
}

/** Porto: guindaste de pórtico e pilhas de contêineres. */
function crane(m: Mesher, to: To): void {
  const steel = paint('#d0562b');
  const white = paint('#ddd9cf');
  const red = paint('#ff3b2a', 3);
  for (const x of [-7, 7])
    for (const z of [-6, 6]) m.box(to, [x - 0.6, x + 0.6], [0, 24], [z - 0.6, z + 0.6], steel);
  for (const y of [9, 23]) {
    for (const z of [-6, 6]) m.box(to, [-7, 7], [y, y + 0.9], [z - 0.4, z + 0.4], steel);
    for (const x of [-7, 7]) m.box(to, [x - 0.4, x + 0.4], [y, y + 0.9], [-6, 6], steel);
  }
  // Lança atravessada para quem chega, com mastro e tirantes
  for (const z of [-1.4, 1.4]) m.box(to, [-31, 15], [24, 25.3], [z - 0.3, z + 0.3], steel);
  for (let x = -30; x < 15; x += 4) m.box(to, [x, x + 0.3], [24, 25.2], [-1.4, 1.4], steel);
  m.box(to, [-31.2, -27], [23.9, 25.4], [-1.8, 1.8], white);
  m.box(to, [6.4, 7.4], [25, 38], [-0.5, 0.5], steel);
  const stay = (from: [number, number], end: [number, number]): void => {
    const a = 0.16;
    for (const z of [-0.2, 0.2])
      for (const flip of [1, -1])
        m.quad(
          [
            to(from[0], from[1] - a * flip, z),
            to(end[0], end[1] - a * flip, z),
            to(end[0], end[1] + a * flip, z),
            to(from[0], from[1] + a * flip, z),
          ],
          steel,
        );
  };
  stay([7, 37.6], [-28, 25.2]);
  stay([7, 37.6], [-12, 25.2]);
  stay([7, 37.6], [14.6, 25.2]);
  m.box(to, [-3, 0.4], [21, 23.8], [-1.6, 1.6], white);
  for (const [x, y] of [
    [6.9, 38],
    [-30.6, 25.4],
  ])
    m.box(to, [x - 0.35, x + 0.35], [y, y + 0.7], [-0.35, 0.35], red);
  const rnd = seeded(77);
  const paints = ['#2f6f8f', '#b8402f', '#c98a2b', '#3f7a55', '#8a8f8e', '#7a3f6a'];
  for (let col = 0; col < 3; col++)
    for (let row = 0; row < 2; row++)
      for (let up = 0; up < 2 + Math.floor(rnd() * 3); up++) {
        const x = -4.2 + col * 4.2;
        const z = 9.5 + row * 3;
        m.box(
          to,
          [x - 2, x + 2],
          [up * 2.6, up * 2.6 + 2.5],
          [z - 1.25, z + 1.25],
          paint(paints[Math.floor(rnd() * paints.length)]),
        );
      }
}

function material(stage: Stage): T.MeshStandardNodeMaterial {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.8 });
  const tone = attribute<'vec3'>('tone', 'vec3');
  const glow = attribute<'float'>('glow', 'float');
  const worn = mx_noise_float(positionWorld.mul(0.9)).mul(0.1).add(0.95);
  streetLit(m, tone.mul(worn), stage, stage.night ? tone.mul(glow.add(0.02)) : undefined);
  return m;
}

/** Fios de poste a poste do mesmo lado. O vão que passaria por dentro de um prédio fica de fora. */
export function wireSpans(posts: readonly Post[]): [Point, Point][] {
  const out: [Point, Point][] = [];
  const y = STREET_POST.height - 0.5;
  for (let i = 0; i + 2 < posts.length; i++) {
    const a = posts[i];
    const b = posts[i + 2];
    const free = Array.from({ length: 21 }, (_, k) => k / 20).every((t) => {
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      return BUILDINGS.every((o) => o.h < 5 || distanceToBox(o, x, z) > 0.8);
    });
    if (free)
      out.push([
        [a.x, y, a.z],
        [b.x, y, b.z],
      ]);
  }
  return out;
}

/** Um cabo com barriga, em fita dupla: fino demais para precisar de volume. */
function cable(m: Mesher, a: Point, b: Point, sag: number, wide: number, p: Paint): Point[] {
  const n = 10;
  const at = (k: number): Point => {
    const t = k / n;
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
      a[2] + (b[2] - a[2]) * t,
    ];
  };
  for (let k = 0; k < n; k++) {
    const [p0, p1] = [at(k), at(k + 1)];
    const lift = (q: Point): Point => [q[0], q[1] + wide, q[2]];
    m.quad([p0, p1, lift(p1), lift(p0)], p);
    m.quad([p1, p0, lift(p0), lift(p1)], p);
  }
  return Array.from({ length: n - 1 }, (_, k) => at(k + 1));
}

/** Marcos, fiação dos postes da cidade e varais de lâmpadas do centro antigo. */
export function createLandmarks(town: readonly Post[], old: readonly Post[], stage: Stage): T.Group {
  const g = new T.Group();
  const mat = material(stage);
  const sizes = { tone: 3, glow: 1 };
  const draw = { mercado: market, igreja: church, guindaste: crane } as const;
  for (const k of Object.keys(LANDMARKS) as (keyof typeof LANDMARKS)[]) {
    const m = new Mesher(sizes);
    const l = LANDMARKS[k];
    draw[k](m, frame(l.x, l.z, l.heading));
    g.add(passes(new T.Mesh(m.build(), mat), { shadow: true, reflection: true }));
  }
  if (stage.quality === 'baixo') return g;
  const m = new Mesher(sizes);
  const black = paint('#17181a');
  for (const [a, b] of wireSpans(town))
    for (const drop of [0, 0.35, 0.8])
      cable(m, [a[0], a[1] - drop, a[2]], [b[0], b[1] - drop, b[2]], 0.9 + drop * 0.3, 0.035, black);
  // Varal: de um poste ao seguinte, do outro lado da rua
  const lamps = bulbs([...old], { ...STREET_POST, arm: 0 });
  for (let i = 0; i + 1 < lamps.length; i++) {
    const [a, b] = [lamps[i], lamps[i + 1]].map(([x, y, z]): Point => [x, y - 1.2, z]);
    for (const q of cable(m, a, b, 1.1, 0.03, black))
      m.box(
        (x, y, z) => [q[0] + x, q[1] + y, q[2] + z],
        [-0.09, 0.09],
        [-0.22, 0],
        [-0.09, 0.09],
        paint('#ffd9a0', 5),
      );
  }
  if (!m.empty) g.add(passes(new T.Mesh(m.build(), mat), {}));
  return g;
}
