import * as T from 'three/webgpu';
import { attribute, color, mix, mx_noise_float, positionWorld, smoothstep, step, vec3 } from 'three/tsl';
import type { BoxDef } from '../contracts';
import { createCrowd, type Person } from './crowd';
import { createBuildings, type Shell } from './facades';
import {
  AXIS,
  BARRIER,
  BUILDINGS,
  COAST,
  distanceToBox,
  KERB,
  LIGHTHOUSE,
  SIDEWALK,
  type Building,
  type Family,
} from './farol';
import { frame, instanced, Mesher, place, seeded } from './kit';
import type { Place } from './patio-scene';
import {
  bulbs,
  createHills,
  createLighthouse,
  createPalms,
  createPosts,
  STREET_POST,
  type Post,
} from './props';
import { at, sideways } from './route';
import { createLandmarks, LANDMARKS } from './landmarks';
import { SECTORS, sectorAt, type Sector } from './sectors';
import { createCloth, crowdSpots } from './seafront';
import { createSigns, signLamps, type Sign } from './signs';
import { passes, streetLit, type Lamp, type Stage } from './stage';
import { createStreet, isSeaside } from './street';

const EDGE = KERB + BARRIER.thick;

/** Postes a cada 26 m, alternando o lado; na orla ficam todos no calçadão. */
type TownPost = Post & { sector: Sector };
function posts(): TownPost[] {
  const out: TownPost[] = [];
  const n = Math.round(AXIS.length / 26);
  for (let i = 0; i < n; i++) {
    const p = at(AXIS, ((i + 0.5) / n) * AXIS.length);
    const side = isSeaside(p.s) ? -1 : i % 2 ? 1 : -1;
    const c = sideways(p, side * (p.width / 2 + EDGE + 0.55));
    out.push({ ...c, yaw: p.heading - (side * Math.PI) / 2, sector: sectorAt(p.s) });
  }
  return out;
}
const POSTS = posts();
const streetLamps = (): Lamp[] =>
  bulbs(POSTS, STREET_POST).map(([x, , z], i) => ({
    x,
    z,
    radius: 9.5,
    color: SECTORS[POSTS[i].sector].lamp,
    power: 4.6,
  }));

/** Letreiros: um deitado em cada comércio e alguns em pé, saindo da fachada dos sobrados. */
function signs(): Sign[] {
  const out: Sign[] = [];
  let k = 0;
  BUILDINGS.forEach((b, i) => {
    const to = frame(b.x, b.z, b.heading);
    const face = (b.w / 2) * b.front;
    const yaw = b.heading + (Math.PI / 2) * b.front;
    if (b.family === 'comercio') {
      const [x, y, z] = to(face + 0.45 * b.front, 5.35, 0);
      out.push({ x, y, z, yaw, size: Math.min(4.6, b.d * 0.36), brand: k++ % 4 });
    } else if (i % 4 === 1) {
      const [x, y, z] = to(face + 0.95 * b.front, 6, b.d * 0.36);
      out.push({ x, y, z, yaw: b.heading, size: 2.6, brand: k++ % 4, upright: true, bothSides: true });
    }
  });
  return out;
}
const SIGNS = signs();
export const farolLamps = (): Lamp[] => [...streetLamps(), ...signLamps(SIGNS)];

/** Quarteirões atrás da primeira fila: caixas com janelas, sem ornamento. */
function backdrop(density: number): Shell[] {
  const rnd = seeded(913);
  const out: Shell[] = [];
  const families: Family[] = ['apartamentos', 'comercio', 'sobrado', 'apartamentos'];
  const STEP = 21;
  for (let z = -330; z < 420; z += STEP)
    for (let x = -46; x < 420; x += STEP) {
      const keep = rnd();
      const seed = rnd();
      const jx = (rnd() - 0.5) * 5;
      const jz = (rnd() - 0.5) * 5;
      const kind = rnd();
      const tall = rnd();
      const size = 13 + rnd() * 5;
      const c = { x: x + jx, z: z + jz };
      let road = Infinity;
      let s = 0;
      for (const p of AXIS.points) {
        const d = Math.hypot(p.x - c.x, p.z - c.z);
        if (d < road) [road, s] = [d, p.s];
      }
      if (road < 26 || road > 260 || keep > 0.35 + density * 0.6) continue;
      if (Math.hypot(c.x - LIGHTHOUSE.x, c.z - LIGHTHOUSE.z) < 70) continue;
      const family = families[Math.floor(kind * 4)];
      const h =
        family === 'sobrado'
          ? 1 + 2 * 3.9
          : 1 + 3.3 * (road < 45 ? 2 + Math.floor(tall * 4) : 4 + Math.floor(tall * tall * 14));
      const b: Shell = {
        ...c,
        w: size,
        d: size,
        h,
        heading: 0,
        kind: 'building',
        family,
        seed,
        front: 1,
        sector: sectorAt(s),
      };
      const clash = (o: BoxDef): boolean => distanceToBox(o, c.x, c.z) < size * 0.72;
      // Os marcos ficam livres, também do lado de quem chega
      if (Object.values(LANDMARKS).some((l) => Math.hypot(l.x - c.x, l.z - c.z) < 27)) continue;
      if (BUILDINGS.some(clash) || out.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < size)) continue;
      out.push(b);
    }
  return out;
}

function palmSpots(density: number): [number, number, number, number][] {
  const rnd = seeded(4211);
  const out: [number, number, number, number][] = [];
  const add = (x: number, z: number): number => out.push([x, z, rnd() * 6.28, 0.72 + rnd() * 0.3]);
  const step = 9 / Math.max(0.55, density);
  for (let s = -34; s < 150; s += step) {
    const p = at(AXIS, s + rnd() * 2);
    const c = sideways(p, -(p.width / 2 + EDGE + 3.6));
    add(c.x, c.z);
  }
  // Pracinha do farol
  for (let i = 0; i < Math.round(9 * density); i++) {
    const a = (i / Math.round(9 * density)) * Math.PI * 2 + 0.4;
    add(LIGHTHOUSE.x + 9 + Math.cos(a) * 11, LIGHTHOUSE.z - 5 + Math.sin(a) * 9);
  }
  // Vãos entre prédios, na calçada da cidade
  for (let s = 250; s < AXIS.length - 50; s += 21 / Math.max(0.5, density)) {
    const p = at(AXIS, s);
    const side = rnd() < 0.5 ? 1 : -1;
    const c = sideways(p, side * (p.width / 2 + EDGE + SIDEWALK - 1));
    if (BUILDINGS.every((b) => distanceToBox(b, c.x, c.z) > 1.2)) add(c.x, c.z);
  }
  const road = (x: number, z: number): boolean =>
    AXIS.points.every((p) => Math.hypot(p.x - x, p.z - z) > p.width / 2 + EDGE + 0.8);
  return out.filter(([x, z]) => road(x, z));
}

const BENCHES = Array.from({ length: 9 }, (_, i) => {
  const p = at(AXIS, -30 + i * 18);
  return { ...sideways(p, -(p.width / 2 + EDGE + 1.9)), heading: p.heading };
});
const STALLS = [22, 58, 98].map((s) => {
  const p = at(AXIS, s);
  return { ...sideways(p, -(p.width / 2 + EDGE + 5.4)), heading: p.heading };
});

/** Público da orla para uma densidade, desviando do que já está no calçadão. */
export function farolCrowd(density: number): Person[] {
  const palms = palmSpots(density).map(([x, z]) => ({ x, z, r: 0.75 }));
  return crowdSpots(density, [
    ...palms,
    ...POSTS.map(({ x, z }) => ({ x, z, r: 0.5 })),
    ...BENCHES.map(({ x, z }) => ({ x, z, r: 1.15 })),
    ...STALLS.map(({ x, z }) => ({ x, z, r: 3.1 })),
  ]);
}

/** Bancos, canteiros, quiosques e barcos: poucas peças, todas numa malha. */
function furniture(stage: Stage): T.Object3D {
  const g = new T.Group();
  const m = new Mesher({ tone: 3 });
  const tone = (hex: string): { tone: number[] } => ({ tone: new T.Color(hex).toArray() });
  for (const c of BENCHES) {
    const to = frame(c.x, c.z, c.heading);
    m.box(to, [-0.25, 0.25], [0.42, 0.5], [-0.9, 0.9], tone('#7a4a2e'));
    m.box(to, [-0.2, 0.2], [0.06, 0.42], [-0.75, -0.6], tone('#8e8a82'));
    m.box(to, [-0.2, 0.2], [0.06, 0.42], [0.6, 0.75], tone('#8e8a82'));
  }
  const paints = ['#1f8f8f', '#c9502a', '#d9a45b'];
  STALLS.forEach((k, i) => {
    const to = frame(k.x, k.z, k.heading);
    m.box(to, [-1.3, 1.3], [0, 1.05], [-1.9, 1.9], tone(paints[i]));
    m.box(to, [-1.2, -1], [1.05, 2.5], [-1.8, 1.8], tone('#d8cdb8'));
    for (const z of [-1.8, 1.7]) m.box(to, [1.1, 1.2], [1.05, 2.5], [z, z + 0.1], tone('#d8cdb8'));
    m.box(to, [-1.8, 2.1], [2.5, 2.66], [-2.4, 2.4], tone('#efe6d6'));
    m.box(to, [2.02, 2.12], [2.24, 2.66], [-2.4, 2.4], tone(paints[i]));
  });
  const mat = new T.MeshStandardNodeMaterial({ roughness: 0.75 });
  const t = attribute<'vec3'>('tone', 'vec3');
  streetLit(mat, t.mul(mx_noise_float(positionWorld.mul(2.1)).mul(0.12).add(0.96)), stage);
  g.add(passes(new T.Mesh(m.build(), mat), { shadow: true, reflection: true }));

  // Barcos de pesca fundeados
  const hull = new T.CylinderGeometry(1, 0.62, 1.1, 16, 1).scale(1.25, 1, 3.6);
  const bm = new T.MeshStandardNodeMaterial({ roughness: 0.7 });
  const band = step(positionWorld.y, -1.05);
  bm.colorNode = mix(color('#e8dcc6'), color('#b8402f'), band).mul(stage.night ? 0.35 : 1);
  if (stage.night) bm.emissiveNode = vec3(0, 0, 0);
  const rnd = seeded(31);
  const boats = Array.from({ length: 9 }, (_, i) => [-88 - rnd() * 60, -110 + i * 19 + rnd() * 8, rnd() * 3]);
  g.add(
    passes(
      instanced(hull, bm, 9, (i) => place(boats[i][0], -1.35, boats[i][1], boats[i][2])),
      { shadow: true },
    ),
  );
  return g;
}

/** Enrocamento ao pé da mureta. */
function rocks(density: number): T.Object3D {
  const rnd = seeded(58);
  const curve = new T.CatmullRomCurve3(
    COAST.map(([x, z]) => new T.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.4,
  );
  const total = curve.getLength();
  const list: T.Matrix4[] = [];
  const n = Math.round(420 * density);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((total * 0.5 + (i / n - 0.5) * 460) / total);
    const size = 0.8 + rnd() * 1.5;
    list.push(
      place(
        p.x - 1.2 - rnd() * 3.4,
        -1.7 + rnd() * 0.5,
        p.z,
        rnd() * 6,
        size,
        size * 0.7,
        size * 1.2,
      ).clone(),
    );
  }
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.95, flatShading: true });
  m.colorNode = mix(color('#3c3834'), color('#6b6258'), smoothstep(-1.4, -0.4, positionWorld.y));
  return passes(
    instanced(new T.IcosahedronGeometry(1, 0), m, n, (i) => list[i]),
    {},
  );
}

export function createFarol(stage: Stage): Place {
  const g = new T.Group();
  const tower = createLighthouse(stage, false);
  tower.root.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
  const palms = createPalms(palmSpots(stage.density), stage);
  const street: Building[] = BUILDINGS;
  g.add(
    createStreet(stage),
    createBuildings(street, backdrop(stage.density), stage, { x: 30, z: 20 }),
    createPosts(POSTS, STREET_POST, stage, (i) => SECTORS[POSTS[i].sector].lamp),
    createLandmarks(
      POSTS.filter((p) => p.sector !== 'orla'),
      POSTS.filter((p) => p.sector === 'sobrados'),
      stage,
    ),
    createSigns(SIGNS, stage),
    palms.root,
    createCloth(stage),
    createCrowd(farolCrowd(stage.density), stage),
    tower.root,
    furniture(stage),
    rocks(stage.density),
    createHills(stage, [
      [330, 700, 330, 130],
      [640, 480, 300, 170],
      [780, 60, 300, 140],
      [660, -420, 320, 120],
      [260, -720, 320, 90],
    ]),
  );
  return { root: g, fields: [palms], beam: tower.beam, bulbs: streetLamps() };
}
