import * as T from 'three/webgpu';
import {
  abs,
  color,
  float,
  floor,
  fract,
  hash,
  mix,
  mx_fractal_noise_float,
  normalView,
  normalWorld,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  step,
  varyingProperty,
  vec2,
  vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TrackDef } from '../contracts';
import { createGround } from './ground';
import { box, instanced, place, seeded, type LodField } from './kit';
import { HALF_X, HALF_Z } from './patio';
import { createHills, createLighthouse, createPalms, createPosts, YARD_POST, type Post } from './props';
import { createSigns, signLamps, type Sign } from './signs';
import { passes, streetLit, type Lamp, type Stage } from './stage';
import { bent, lampRelief, onWall } from './surface';

const postsAround = (): Post[] => {
  const out: Post[] = [];
  for (let x = -100; x <= 100; x += 40)
    out.push({ x, z: HALF_Z + 1.2, yaw: Math.PI / 2 }, { x, z: -HALF_Z - 1.2, yaw: Math.PI / 2 });
  for (let z = -60; z <= 60; z += 40)
    out.push({ x: HALF_X + 1.2, z, yaw: 0 }, { x: -HALF_X - 1.2, z, yaw: 0 });
  return out;
};
const POSTS = postsAround();
const SIGNS: Sign[] = [
  { x: -34, y: 8.4, z: HALF_Z + 11.8, yaw: Math.PI, size: 9, brand: 0 },
  { x: 34, y: 8.4, z: HALF_Z + 11.8, yaw: Math.PI, size: 9, brand: 1 },
  { x: -40, y: 8.4, z: -HALF_Z - 11.8, yaw: 0, size: 9, brand: 2 },
  { x: 48, y: 8.4, z: -HALF_Z - 11.8, yaw: 0, size: 9, brand: 3 },
];
/** Refletores do pátio e letreiros dos galpões. */
export const patioLamps = (): Lamp[] => [
  ...POSTS.map((p) => ({ x: p.x * 0.96, z: p.z * 0.95, radius: 19, color: '#ffb46b', power: 3.4 })),
  ...signLamps(SIGNS).map((l) => ({ ...l, radius: 9, power: 1.6 })),
];

function walls(track: TrackDef, stage: Stage): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.9 });
  const run = positionWorld.x.add(positionWorld.z);
  const dirt = mx_fractal_noise_float(vec2(run.mul(0.5), positionWorld.y.mul(2)), 3);
  const seam = step(0.985, fract(run.div(4)));
  const stripe = step(0.42, positionWorld.y)
    .mul(step(positionWorld.y, 0.78))
    .mul(step(0.5, fract(run.div(4))));
  let c = mix(color('#b9ae9e'), color('#8d8375'), smoothstep(-0.2, 0.6, dirt));
  // A tinta sai primeiro do que está saltado no concreto
  const skin = onWall(stage, 'concrete');
  const paint = smoothstep(1.35, 1, skin.tone.add(dirt.mul(0.35)));
  c = mix(
    c,
    color('#1f8f8f'),
    stripe
      .mul(smoothstep(-0.7, 0.1, dirt))
      .mul(0.85)
      .mul(paint),
  );
  streetLit(m, mix(c, c.mul(0.35), seam).mul(skin.tone), stage, undefined, lampRelief(skin.tilt));
  m.roughnessNode = skin.rough.add(0.9);
  m.normalNode = bent(normalView, skin.tilt);
  const g = new T.Group();
  for (const b of track.solids) {
    const w = new T.Mesh(box(b.w, b.h, b.d, 0, b.h / 2, 0), m);
    w.position.set(b.x, 0, b.z);
    w.rotation.y = b.heading;
    g.add(w);
  }
  return passes(g, { shadow: true, reflection: true });
}

function warehouses(stage: Stage): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.75, metalness: 0.1 });
  const run = positionWorld.x.add(positionWorld.z);
  const ribs = sin(run.mul(14)).mul(0.5).add(0.5);
  const rust = mx_fractal_noise_float(vec2(run.mul(0.35), positionWorld.y.mul(0.25)), 4);
  const roof = step(0.35, normalWorld.y);
  const side = mix(color('#c9bda5'), color('#8f5f45'), smoothstep(0.1, 0.6, rust));
  streetLit(
    m,
    mix(side.mul(ribs.mul(0.25).add(0.8)), color('#8b8c8c').mul(ribs.mul(0.2).add(0.8)), roof),
    stage,
  );
  const shape = new T.Shape([
    new T.Vector2(-15, 0),
    new T.Vector2(15, 0),
    new T.Vector2(15, 8),
    new T.Vector2(0, 12.5),
    new T.Vector2(-15, 8),
  ]);
  const hall = new T.ExtrudeGeometry(shape, { depth: 22, bevelEnabled: false });
  const door = box(7, 5.5, 0.3, 0, 2.75, -0.1);
  const g = new T.Group();
  const spots: [number, number, number][] = [
    [-70, HALF_Z + 12, 0],
    [-34, HALF_Z + 12, 0],
    [34, HALF_Z + 12, 0],
    [72, HALF_Z + 12, 0],
    [-40, -HALF_Z - 12, Math.PI],
    [48, -HALF_Z - 12, Math.PI],
  ];
  g.add(instanced(hall, m, spots.length, (i) => place(spots[i][0], 0, spots[i][1], spots[i][2])));
  const dm = new T.MeshStandardNodeMaterial({ roughness: 0.6 });
  streetLit(dm, color('#2f6f73').mul(sin(positionWorld.y.mul(20)).mul(0.12).add(0.9)), stage);
  g.add(instanced(door, dm, spots.length, (i) => place(spots[i][0], 0, spots[i][1], spots[i][2])));
  return passes(g, { shadow: true, reflection: true });
}

function containers(rnd: () => number, stage: Stage): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0.15 });
  const ribs = sin(positionGeometry.z.mul(24)).mul(0.5).add(0.5);
  const stain = mx_fractal_noise_float(positionWorld.xy.add(positionWorld.zx).mul(0.7), 3);
  const shade = float(1)
    .sub(ribs.mul(0.22))
    .mul(float(1).sub(smoothstep(0, 0.7, stain).mul(0.35)));
  // A cor de cada peça já multiplica `colorNode`; na luz dos postes ela entra à mão
  streetLit(m, varyingProperty<'vec3'>('vec3', 'vInstanceColor').mul(shade), stage);
  m.colorNode = vec3(shade);
  const tones = ['#1f7f80', '#b5452f', '#d8cdb4', '#34567a', '#c98a35', '#6b6f73'];
  const list: [number, number, number][] = [];
  for (let c = 0; c < 9; c++) {
    const high = 1 + Math.floor(rnd() * 3);
    for (let r = 0; r < 2; r++)
      for (let h = 0; h < Math.max(1, high - r); h++)
        list.push([HALF_X + 6 + r * 3, h * 2.6, -48 + c * 13.4]);
  }
  const mesh = instanced(
    box(2.45, 2.55, 12.1, 0, 1.28, 0),
    m,
    list.length,
    (i) => place(...list[i], 0),
    () => tones[Math.floor(rnd() * tones.length)],
  );
  return passes(mesh, { shadow: true, reflection: true });
}

function saltPiles(stage: Stage): T.Object3D {
  const geo = new T.ConeGeometry(1, 1, 40, 12).translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.x);
    const k = 1 + 0.07 * Math.sin(a * 5 + v.y * 9) + 0.05 * Math.sin(a * 11);
    pos.setXYZ(i, v.x * k, Math.min(v.y, 0.9 + 0.02 * Math.sin(a * 3)), v.z * k);
  }
  geo.computeVertexNormals();
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.85 });
  const salt = mix(
    color('#f1ece4'),
    color('#c9bcae'),
    smoothstep(-0.2, 0.6, mx_fractal_noise_float(positionWorld.mul(0.35), 3)),
  );
  streetLit(m, stage.night ? salt.mul(0.5) : salt, stage);
  const list: [number, number, number, number][] = [
    [HALF_X + 34, -66, 24, 15],
    [HALF_X + 62, -30, 28, 18],
    [HALF_X + 40, 22, 20, 12],
    [HALF_X + 70, 40, 26, 16],
  ];
  const mesh = instanced(geo, m, list.length, (i) =>
    place(list[i][0], 0, list[i][1], i, list[i][2], list[i][3], list[i][2]),
  );
  return passes(mesh, { shadow: true });
}

/** Pórticos do cais, guindaste em silhueta contra o sol. */
function cranes(): T.Object3D {
  const legs = [-7, 7].flatMap((z) => [-6, 6].map((x) => box(0.9, 24, 0.9, x, 12, z)));
  const geo = mergeGeometries([
    ...legs,
    box(1, 1, 15, -6, 9, 0),
    box(1, 1, 15, 6, 9, 0),
    box(13, 1.2, 1.2, 0, 24, -7),
    box(13, 1.2, 1.2, 0, 24, 7),
    box(56, 1.8, 1.4, -14, 25.5, -2),
    box(56, 1.8, 1.4, -14, 25.5, 2),
    box(1, 13, 1, 6, 31, 0),
    new T.BoxGeometry(31, 0.35, 0.35).rotateZ(0.42).translate(-8, 31.5, 0),
    box(5, 3.2, 5, 9, 27, 0),
  ]);
  const m = new T.MeshStandardNodeMaterial({ color: '#b4543a', roughness: 0.7 });
  const mesh = instanced(geo, m, 2, (i) => place(-162, 0, 30 + i * 70, 0));
  return passes(mesh, { shadow: true, reflection: true });
}

/** Cidade ao fundo, com fachadas e janelas acesas no próprio material. */
function skyline(rnd: () => number, stage: Stage): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.8 });
  const wall = float(1).sub(step(0.7, abs(normalWorld.y)));
  const cell = vec2(positionWorld.x.add(positionWorld.z).mul(0.3), positionWorld.y.mul(0.31));
  const f = fract(cell);
  const id = floor(cell);
  const glass = step(0.22, f.x).mul(step(f.x, 0.78)).mul(step(0.3, f.y)).mul(step(f.y, 0.78)).mul(wall);
  const lit = step(stage.night ? 0.58 : 0.86, hash(id.x.mul(17.3).add(id.y.mul(91.7)).add(9000)));
  m.colorNode = mix(float(1), float(0.32), glass).mul(stage.night ? 0.5 : 1);
  const warm = mix(color('#ffb469'), color('#a9d2ff'), step(0.8, hash(id.x.add(id.y.mul(57)).add(900))));
  m.emissiveNode = (stage.night ? warm : color('#ffb469')).mul(glass).mul(lit).mul(0.9);
  const tones = ['#c8b8a2', '#b99d8b', '#a7adae', '#d6c7b0', '#9c8f8a'];
  const n = Math.round(150 * stage.density);
  const mesh = instanced(
    new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    m,
    n,
    () => {
      const north = rnd() < 0.55;
      const x = north ? -110 + rnd() * 560 : 250 + rnd() * 320;
      const z = north ? 190 + rnd() * 260 : -380 + rnd() * 600;
      const h = 10 + rnd() * 22 + (rnd() < 0.25 ? 30 + rnd() * 34 : 0);
      return place(x, 0, z, 0, 14 + rnd() * 16, h, 14 + rnd() * 16);
    },
    () => tones[Math.floor(rnd() * tones.length)],
  );
  return passes(mesh, { shadow: true, reflection: true });
}

function palmSpots(density: number): [number, number, number, number][] {
  const rnd = seeded(77);
  const spots: [number, number, number, number][] = [];
  const n = Math.round(26 * density);
  for (let i = 0; i < n; i++)
    spots.push([
      -HALF_X - 9 - rnd() * 12,
      -HALF_Z + ((i + rnd() * 0.6) / n) * HALF_Z * 2.2,
      rnd() * 6.28,
      0.8 + rnd() * 0.45,
    ]);
  const m = Math.round(12 * density);
  for (let i = 0; i < m; i++)
    spots.push([
      -8 + (i % 3) * 5 + rnd() * 3,
      HALF_Z + 6 + Math.floor(i / 3) * 9 + rnd() * 4,
      rnd() * 6.28,
      0.8 + rnd() * 0.4,
    ]);
  return spots;
}

export interface Place {
  root: T.Group;
  fields: LodField[];
  beam: T.Object3D | null;
  /** Lâmpadas que podem iluminar o carro. */
  bulbs: Lamp[];
}

export function createPatio(track: TrackDef, stage: Stage): Place {
  const rnd = seeded(20251);
  const g = new T.Group();
  const far = createLighthouse(stage, true);
  far.root.position.set(-330, 0, 190);
  const palms = createPalms(palmSpots(stage.density), stage);
  g.add(
    createGround(stage),
    walls(track, stage),
    warehouses(stage),
    containers(rnd, stage),
    saltPiles(stage),
    palms.root,
    createPosts(POSTS, YARD_POST, stage),
    cranes(),
    far.root,
    skyline(rnd, stage),
    createHills(stage, [
      [160, 820, 330, 120],
      [520, 760, 300, 170],
      [860, 420, 320, 150],
      [900, -80, 300, 110],
      [720, -560, 340, 140],
      [200, -760, 300, 90],
    ]),
    createSigns(SIGNS, stage),
  );
  return { root: g, fields: [palms], beam: far.beam, bulbs: patioLamps().slice(0, POSTS.length) };
}
