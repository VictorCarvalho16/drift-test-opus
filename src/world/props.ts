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
  normalWorld,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  step,
  vec2,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONE, PROP_STRIDE, type TrackDef } from '../contracts';
import { HALF_X, HALF_Z } from './patio';

/** Aleatório com semente: o cenário é sempre o mesmo. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const mat4 = new T.Matrix4();
const place = (x: number, y: number, z: number, ry: number, sx = 1, sy = 1, sz = 1): T.Matrix4 =>
  mat4.compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry),
    new T.Vector3(sx, sy, sz),
  );

function instanced(
  geo: T.BufferGeometry,
  mat: T.Material,
  n: number,
  set: (i: number) => T.Matrix4,
  tint?: (i: number) => string,
): T.InstancedMesh {
  const m = new T.InstancedMesh(geo, mat, n);
  const c = new T.Color();
  for (let i = 0; i < n; i++) {
    m.setMatrixAt(i, set(i));
    if (tint) m.setColorAt(i, c.set(tint(i)));
  }
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number): T.BufferGeometry =>
  new T.BoxGeometry(w, h, d).translate(x, y, z);

function walls(track: TrackDef): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.9 });
  const run = positionWorld.x.add(positionWorld.z);
  const dirt = mx_fractal_noise_float(vec2(run.mul(0.5), positionWorld.y.mul(2)), 3);
  const seam = step(0.985, fract(run.div(4)));
  const stripe = step(0.42, positionWorld.y)
    .mul(step(positionWorld.y, 0.78))
    .mul(step(0.5, fract(run.div(4))));
  let c = mix(color('#b9ae9e'), color('#8d8375'), smoothstep(-0.2, 0.6, dirt));
  c = mix(c, color('#1f8f8f'), stripe.mul(smoothstep(-0.7, 0.1, dirt)).mul(0.85));
  m.colorNode = mix(c, c.mul(0.35), seam);
  const g = new T.Group();
  for (const b of track.solids) {
    const w = new T.Mesh(box(b.w, b.h, b.d, 0, b.h / 2, 0), m);
    w.position.set(b.x, 0, b.z);
    w.rotation.y = b.heading;
    w.castShadow = w.receiveShadow = true;
    g.add(w);
  }
  return g;
}

function warehouses(): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.75, metalness: 0.1 });
  const run = positionWorld.x.add(positionWorld.z);
  const ribs = sin(run.mul(14)).mul(0.5).add(0.5);
  const rust = mx_fractal_noise_float(vec2(run.mul(0.35), positionWorld.y.mul(0.25)), 4);
  const roof = step(0.35, normalWorld.y);
  const side = mix(color('#c9bda5'), color('#8f5f45'), smoothstep(0.1, 0.6, rust));
  m.colorNode = mix(side.mul(ribs.mul(0.25).add(0.8)), color('#8b8c8c').mul(ribs.mul(0.2).add(0.8)), roof);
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
  dm.colorNode = color('#2f6f73').mul(sin(positionWorld.y.mul(20)).mul(0.12).add(0.9));
  g.add(instanced(door, dm, spots.length, (i) => place(spots[i][0], 0, spots[i][1], spots[i][2])));
  return g;
}

function containers(rnd: () => number): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0.15 });
  const ribs = sin(positionGeometry.z.mul(24)).mul(0.5).add(0.5);
  const stain = mx_fractal_noise_float(positionWorld.xy.add(positionWorld.zx).mul(0.7), 3);
  m.colorNode = float(1)
    .sub(ribs.mul(0.22))
    .mul(float(1).sub(smoothstep(0, 0.7, stain).mul(0.35)));
  const tones = ['#1f7f80', '#b5452f', '#d8cdb4', '#34567a', '#c98a35', '#6b6f73'];
  const list: [number, number, number][] = [];
  for (let c = 0; c < 9; c++) {
    const high = 1 + Math.floor(rnd() * 3);
    for (let r = 0; r < 2; r++)
      for (let h = 0; h < Math.max(1, high - r); h++)
        list.push([HALF_X + 6 + r * 3, h * 2.6, -48 + c * 13.4]);
  }
  return instanced(
    box(2.45, 2.55, 12.1, 0, 1.28, 0),
    m,
    list.length,
    (i) => place(...list[i], 0),
    () => tones[Math.floor(rnd() * tones.length)],
  );
}

function saltPiles(): T.Object3D {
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
  m.colorNode = mix(
    color('#f1ece4'),
    color('#c9bcae'),
    smoothstep(-0.2, 0.6, mx_fractal_noise_float(positionWorld.mul(0.35), 3)),
  );
  const list: [number, number, number, number][] = [
    [HALF_X + 34, -66, 24, 15],
    [HALF_X + 62, -30, 28, 18],
    [HALF_X + 40, 22, 20, 12],
    [HALF_X + 70, 40, 26, 16],
  ];
  return instanced(geo, m, list.length, (i) =>
    place(list[i][0], 0, list[i][1], i, list[i][2], list[i][3], list[i][2]),
  );
}

/** Palmeira: tronco curvo e folhas arqueadas com folíolos. */
function palmGeometry(rnd: () => number): { trunk: T.BufferGeometry; crown: T.BufferGeometry } {
  const curve = new T.QuadraticBezierCurve3(
    new T.Vector3(0, 0, 0),
    new T.Vector3(0.15, 4.5, 0),
    new T.Vector3(1.1, 8.6, 0.2),
  );
  const trunk = new T.TubeGeometry(curve, 12, 0.17, 7);
  const top = curve.getPoint(1);
  const verts: number[] = [];
  const FRONDS = 17;
  for (let f = 0; f < FRONDS; f++) {
    const yaw = (f / FRONDS) * Math.PI * 2 + rnd() * 0.3;
    const lift = 0.95 - (f % 3) * 0.5 + rnd() * 0.15;
    const len = 3.3 + rnd() * 0.6;
    const at = (k: number): [number, number] => [
      len * (k - 0.16 * k * k),
      len * (lift * k - (0.62 + lift * 0.35) * k * k * 1.25),
    ];
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const N = 13;
    for (let i = 1; i <= N; i++) {
      const k = i / N;
      const [r0, y0] = at(k - 0.04);
      const [r1, y1] = at(k + 0.035);
      const wide = 0.75 * Math.sin(Math.PI * Math.min(0.97, 0.16 + k * 0.82));
      for (const s of [-1, 1]) {
        // Folíolo: triângulo preso à nervura, caindo para o lado e para a ponta
        const tipR = r1 + 0.32;
        const tipY = y1 - wide * 0.55;
        const a = [top.x + dx * r0, top.y + y0, top.z + dz * r0];
        const b = [top.x + dx * r1, top.y + y1, top.z + dz * r1];
        const c = [top.x + dx * tipR - dz * s * wide, top.y + tipY, top.z + dz * tipR + dx * s * wide];
        verts.push(...a, ...(s > 0 ? [...b, ...c] : [...c, ...b]));
      }
    }
  }
  const crown = new T.BufferGeometry();
  crown.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  crown.computeVertexNormals();
  return { trunk, crown };
}

function palms(rnd: () => number, density: number): T.Object3D {
  const { trunk, crown } = palmGeometry(rnd);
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
  const tm = new T.MeshStandardNodeMaterial({ roughness: 0.95 });
  tm.colorNode = color('#7a6552').mul(sin(positionWorld.y.mul(16)).mul(0.12).add(0.88));
  const cm = new T.MeshStandardNodeMaterial({ roughness: 0.55, side: T.DoubleSide });
  cm.colorNode = mix(color('#3f6b35'), color('#86913f'), smoothstep(7.5, 10, positionGeometry.y));
  const set = (i: number): T.Matrix4 =>
    place(spots[i][0], 0, spots[i][1], spots[i][2], spots[i][3], spots[i][3], spots[i][3]);
  const g = new T.Group();
  g.add(instanced(trunk, tm, spots.length, set), instanced(crown, cm, spots.length, set));
  return g;
}

function lampPosts(): T.Object3D {
  const geo = mergeGeometries([
    new T.CylinderGeometry(0.09, 0.16, 12, 8).translate(0, 6, 0),
    box(2.6, 0.12, 0.12, 0, 12, 0),
    box(0.7, 0.14, 0.4, -1.3, 11.9, 0),
    box(0.7, 0.14, 0.4, 1.3, 11.9, 0),
  ]);
  const spots: [number, number, number][] = [];
  for (let x = -100; x <= 100; x += 40) spots.push([x, HALF_Z + 1.2, 0], [x, -HALF_Z - 1.2, 0]);
  for (let z = -60; z <= 60; z += 40)
    spots.push([HALF_X + 1.2, z, Math.PI / 2], [-HALF_X - 1.2, z, Math.PI / 2]);
  return instanced(
    geo,
    new T.MeshStandardNodeMaterial({ color: '#59605f', roughness: 0.5, metalness: 0.5 }),
    spots.length,
    (i) => place(spots[i][0], 0, spots[i][1], spots[i][2]),
  );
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
  return instanced(geo, m, 2, (i) => place(-162, 0, 30 + i * 70, 0));
}

function lighthouse(): T.Object3D {
  const g = new T.Group();
  const tower = new T.MeshStandardNodeMaterial({ roughness: 0.8 });
  tower.colorNode = mix(color('#efe6d6'), color('#b8402f'), step(0.5, fract(positionWorld.y.div(11))));
  const body = new T.Mesh(new T.CylinderGeometry(2.6, 4.4, 34, 24).translate(0, 20, 0), tower);
  const lampMat = new T.MeshBasicNodeMaterial();
  lampMat.colorNode = color('#ffe2a6').mul(3);
  const lamp = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, 3, 16).translate(0, 39.2, 0), lampMat);
  const dark = new T.MeshStandardNodeMaterial({ color: '#34383b', roughness: 0.6 });
  const cap = new T.Mesh(
    mergeGeometries([
      new T.ConeGeometry(2.6, 2.4, 16).translate(0, 42, 0),
      new T.CylinderGeometry(3.5, 3.5, 0.5, 24).translate(0, 37.3, 0),
    ]),
    dark,
  );
  const rock = new T.Mesh(
    new T.IcosahedronGeometry(20, 2).scale(1, 0.22, 0.8),
    new T.MeshStandardNodeMaterial({ color: '#4e463f', roughness: 1, flatShading: true }),
  );
  g.add(body, lamp, cap, rock);
  g.position.set(-330, 0, 190);
  return g;
}

/** Cidade ao fundo, com fachadas e janelas acesas no próprio material. */
function skyline(rnd: () => number, density: number): T.Object3D {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.8 });
  const wall = float(1).sub(step(0.7, abs(normalWorld.y)));
  const cell = vec2(positionWorld.x.add(positionWorld.z).mul(0.3), positionWorld.y.mul(0.31));
  const f = fract(cell);
  const id = floor(cell);
  const glass = step(0.22, f.x).mul(step(f.x, 0.78)).mul(step(0.3, f.y)).mul(step(f.y, 0.78)).mul(wall);
  const lit = step(0.86, hash(id.x.mul(17.3).add(id.y.mul(91.7)).add(9000)));
  m.colorNode = mix(float(1), float(0.32), glass);
  m.emissiveNode = color('#ffb469').mul(glass).mul(lit).mul(0.9);
  const tones = ['#c8b8a2', '#b99d8b', '#a7adae', '#d6c7b0', '#9c8f8a'];
  const n = Math.round(150 * density);
  return instanced(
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
}

/** Morros ao fundo para fechar o horizonte do lado da terra. */
function hills(): T.Object3D {
  const geo = new T.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = new T.MeshStandardNodeMaterial({ roughness: 1 });
  m.colorNode = mix(
    color('#35503d'),
    color('#4f6149'),
    smoothstep(-0.4, 0.5, mx_fractal_noise_float(positionWorld.mul(0.02), 4)),
  );
  const list: [number, number, number, number][] = [
    [160, 820, 330, 120],
    [520, 760, 300, 170],
    [860, 420, 320, 150],
    [900, -80, 300, 110],
    [720, -560, 340, 140],
    [200, -760, 300, 90],
  ];
  const mesh = instanced(geo, m, list.length, (i) =>
    place(list[i][0], 0, list[i][1], i, list[i][2], list[i][3], list[i][2] * 0.7),
  );
  mesh.castShadow = false;
  return mesh;
}

export class Cones {
  readonly mesh: T.InstancedMesh;
  private readonly p = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly s = new T.Vector3(1, 1, 1);
  constructor(private readonly count: number) {
    const m = new T.MeshStandardNodeMaterial({ roughness: 0.55 });
    const y = positionGeometry.y;
    m.colorNode = mix(color('#e2571e'), color('#f4efe4'), step(0.02, y).mul(step(y, 0.16)));
    const geo = mergeGeometries([
      new T.CylinderGeometry(0.03, 0.15, CONE.height - 0.05, 20).translate(0, 0.025, 0),
      box(0.4, 0.05, 0.4, 0, -CONE.height / 2 + 0.025, 0),
    ]);
    this.mesh = new T.InstancedMesh(geo, m, count);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  update(props: Float32Array): void {
    for (let i = 0; i < this.count; i++) {
      this.p.fromArray(props, i * PROP_STRIDE);
      this.q.fromArray(props, i * PROP_STRIDE + 3);
      this.mesh.setMatrixAt(i, mat4.compose(this.p, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function createScenery(track: TrackDef, density: number): T.Group {
  const rnd = seeded(20251);
  const g = new T.Group();
  g.add(
    walls(track),
    warehouses(),
    containers(rnd),
    saltPiles(),
    palms(rnd, density),
    lampPosts(),
    cranes(),
    lighthouse(),
    skyline(rnd, density),
    hills(),
  );
  g.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  return g;
}
