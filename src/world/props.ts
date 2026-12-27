import * as T from 'three/webgpu';
import {
  color,
  float,
  floor,
  fract,
  hash,
  instancedBufferAttribute,
  length,
  mix,
  mx_fractal_noise_float,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  step,
  uv,
  vec2,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONE, PROP_STRIDE } from '../contracts';
import { box, instanced, LodField, place, seeded } from './kit';
import { passes, streetLit, type Stage } from './stage';
import { palmSway } from './wind';

const mat4 = new T.Matrix4();

/** Palmeira: tronco curvo e folhas arqueadas com folíolos. */
function palmGeometry(
  rnd: () => number,
  FRONDS: number,
  N: number,
  ring: number,
): { trunk: T.BufferGeometry; crown: T.BufferGeometry; top: T.Vector3 } {
  const curve = new T.QuadraticBezierCurve3(
    new T.Vector3(0, 0, 0),
    new T.Vector3(0.15, 4.5, 0),
    new T.Vector3(1.1, 8.6, 0.2),
  );
  const trunk = new T.TubeGeometry(curve, ring > 4 ? 12 : 4, 0.17, ring);
  const top = curve.getPoint(1);
  const verts: number[] = [];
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
    for (let i = 1; i <= N; i++) {
      const k = i / N;
      const [r0, y0] = at(k - 0.52 / N);
      const [r1, y1] = at(k + 0.455 / N);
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
  return { trunk, crown, top };
}

/** Palmeiras com dois níveis de detalhe, ao vento. `spots`: x, z, giro, tamanho. */
export function createPalms(spots: [number, number, number, number][], stage: Stage): LodField {
  const rnd = seeded(20251);
  const near = palmGeometry(rnd, 17, 13, 7);
  const far = palmGeometry(rnd, 11, 5, 4);
  const tm = new T.MeshStandardNodeMaterial({ roughness: 0.95 });
  streetLit(
    tm,
    color('#7a6552')
      .mul(sin(positionWorld.y.mul(16)).mul(0.12).add(0.88))
      .mul(stage.night ? 0.7 : 1),
    stage,
  );
  const cm = new T.MeshStandardNodeMaterial({ roughness: 0.55, side: T.DoubleSide });
  streetLit(
    cm,
    mix(color('#3f6b35'), color('#86913f'), smoothstep(7.5, 10, positionGeometry.y)).mul(
      stage.night ? 0.45 : 1,
    ),
    stage,
  );
  tm.positionNode = palmSway(stage, near.top, false);
  cm.positionNode = palmSway(stage, near.top, true);
  const matrices = new Float32Array(spots.length * 16);
  spots.forEach(([x, z, turn, size], i) => place(x, 0, z, turn, size).toArray(matrices, i * 16));
  const field = new LodField(
    matrices,
    [
      [near.trunk, tm],
      [near.crown, cm],
    ],
    [
      [far.trunk, tm],
      [far.crown, cm],
    ],
    stage.quality === 'baixo' ? 30 : 70,
  );
  passes(field.root, { shadow: true });
  // O reflexo só precisa da versão simples
  if (stage.quality === 'alto') for (const m of field.root.children) m.layers.enable(1);
  return field;
}

export interface Post {
  x: number;
  z: number;
  /** Direção do braço (rad). */
  yaw: number;
}
interface PostShape {
  height: number;
  arm: number;
  both: boolean;
}
export const STREET_POST: PostShape = { height: 8.6, arm: 2.6, both: false };
export const YARD_POST: PostShape = { height: 12, arm: 1.3, both: true };
/** Onde fica cada lâmpada, no mundo. */
export const bulbs = (posts: Post[], s: PostShape): [number, number, number][] =>
  posts.flatMap((p) =>
    (s.both ? [1, -1] : [1]).map((k): [number, number, number] => [
      p.x + Math.sin(p.yaw) * s.arm * k,
      s.height - 0.12,
      p.z + Math.cos(p.yaw) * s.arm * k,
    ]),
  );

/** Postes, luminárias e, à noite, o halo da garoa em volta da lâmpada. */
export function createPosts(
  posts: Post[],
  s: PostShape,
  stage: Stage,
  tone: (post: number) => string = () => '#ffb46b',
): T.Group {
  const g = new T.Group();
  const reach = s.arm + 0.25;
  const pole = mergeGeometries([
    new T.CylinderGeometry(0.07, 0.13, s.height, 8, 1, true).translate(0, s.height / 2, 0),
    box(0.1, 0.1, s.both ? reach * 2 : reach, 0, s.height, s.both ? 0 : reach / 2),
    box(0.34, 0.5, 0.34, 0, 0.25, 0),
  ]);
  const heads = mergeGeometries(
    (s.both ? [1, -1] : [1]).map((k) => box(0.34, 0.1, 0.75, 0, s.height - 0.08, s.arm * k)),
  );
  const set = (i: number): T.Matrix4 => place(posts[i].x, 0, posts[i].z, posts[i].yaw);
  const pm = new T.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.4 });
  streetLit(pm, color('#59605f').rgb, stage);
  g.add(passes(instanced(pole, pm, posts.length, set), { shadow: true, reflection: true }));
  // Luminárias e halos, um conjunto por cor de lâmpada
  for (const t of new Set(posts.map((_, i) => tone(i)))) {
    const some = posts.filter((_, i) => tone(i) === t);
    const hm = new T.MeshStandardNodeMaterial({ roughness: 0.4 });
    hm.colorNode = color('#8d918c');
    if (stage.night)
      hm.emissiveNode = color(t)
        .mul(step(positionWorld.y, s.height - 0.05))
        .mul(14);
    const at = (i: number): T.Matrix4 => place(some[i].x, 0, some[i].z, some[i].yaw);
    g.add(passes(instanced(heads, hm, some.length, at), { reflection: true }));
    if (stage.night) g.add(passes(createHalos(bulbs(some, s), t, 2.6, 0.5), { reflection: true }));
  }
  return g;
}

/** Brilho redondo em volta de luzes: faz nos presets sem bloom o papel dele. */
export function createHalos(
  at: [number, number, number][],
  tone: string,
  size: number,
  power: number,
): T.Mesh {
  const where = new T.InstancedBufferAttribute(new Float32Array(at.flat()), 3);
  const m = new T.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  m.positionNode = instancedBufferAttribute<'vec3'>(where, 'vec3');
  m.scaleNode = float(size);
  const d = length(uv().sub(0.5)).mul(2);
  m.colorNode = color(tone).mul(power);
  m.opacityNode = smoothstep(1, 0, d).pow(3);
  m.fog = false;
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), m);
  mesh.count = at.length;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = 'halo';
  return mesh;
}

/** Farol antigo. À noite os fachos giram; `beam` é o que deve rodar. */
export function createLighthouse(stage: Stage, rock: boolean): { root: T.Group; beam: T.Object3D | null } {
  const g = new T.Group();
  const tower = new T.MeshStandardNodeMaterial({ roughness: 0.8 });
  const worn = smoothstep(0.1, 0.7, mx_fractal_noise_float(positionWorld.mul(0.6), 3))
    .mul(0.25)
    .oneMinus();
  const stripes = mix(color('#efe6d6'), color('#b8402f'), step(0.5, fract(positionWorld.y.div(9.2))));
  streetLit(tower, stripes.mul(worn), stage, stage.night ? stripes.mul(0.05) : undefined);
  const body = new T.Mesh(
    mergeGeometries([
      new T.CylinderGeometry(2.1, 3.4, 27, 28, 1, true).translate(0, 14.5, 0),
      new T.CylinderGeometry(4.2, 4.4, 1.2, 8).translate(0, 0.6, 0),
    ]),
    tower,
  );
  const lampMat = new T.MeshBasicNodeMaterial({ fog: false });
  lampMat.colorNode = color('#ffe2a6').mul(stage.night ? 7 : 3);
  const lamp = new T.Mesh(new T.CylinderGeometry(1.25, 1.25, 2.3, 16).translate(0, 30, 0), lampMat);
  const dark = new T.MeshStandardNodeMaterial({ color: '#34383b', roughness: 0.6 });
  const bars = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return box(0.12, 2.4, 0.12, Math.cos(a) * 1.5, 30, Math.sin(a) * 1.5);
  });
  const trim = new T.Mesh(
    mergeGeometries([
      new T.CylinderGeometry(0.15, 2.1, 1.9, 16).translate(0, 32.1, 0),
      new T.CylinderGeometry(3, 2.4, 0.5, 24).translate(0, 28.3, 0),
      new T.TorusGeometry(2.9, 0.05, 6, 32).rotateX(Math.PI / 2).translate(0, 29.5, 0),
      ...bars,
      box(1.3, 2.4, 0.5, 0, 2.4, 3.05),
      ...[9, 15, 21].map((y) => box(0.7, 1.3, 0.4, 0, y, 3.35 - y * 0.047)),
    ]),
    dark,
  );
  passes(body, { shadow: true, reflection: true });
  passes(trim, { shadow: true, reflection: true });
  g.add(body, trim, passes(lamp, { reflection: true }));
  if (rock) {
    const m = new T.MeshStandardNodeMaterial({ color: '#4e463f', roughness: 1, flatShading: true });
    g.add(passes(new T.Mesh(new T.IcosahedronGeometry(20, 2).scale(1, 0.22, 0.8), m), {}));
  }
  if (!stage.night) return { root: g, beam: null };
  const bm = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    fog: false,
  });
  const along = positionGeometry.z.abs().div(130);
  bm.colorNode = color('#ffe2b0');
  bm.opacityNode = smoothstep(1, 0, along).pow(2).mul(0.05);
  const cone = (k: number): T.BufferGeometry =>
    new T.CylinderGeometry(6, 0.7, 130, 20, 1, true).rotateX((Math.PI / 2) * k).translate(0, 0, 65 * k);
  const beam = new T.Mesh(mergeGeometries([cone(1), cone(-1)]), bm);
  beam.position.y = 30;
  beam.frustumCulled = false;
  beam.renderOrder = 3;
  g.add(beam, createHalos([[0, 30, 0]], '#ffdf9f', 16, 0.8));
  return { root: g, beam };
}

/** Morros ao fundo para fechar o horizonte do lado da terra. */
export function createHills(stage: Stage, list: [number, number, number, number][]): T.Object3D {
  const geo = new T.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = new T.MeshStandardNodeMaterial({ roughness: 1 });
  const forest = mix(
    color('#35503d'),
    color('#4f6149'),
    smoothstep(-0.4, 0.5, mx_fractal_noise_float(positionWorld.mul(0.02), 4)),
  );
  // À noite sobram silhueta e casas acesas na encosta
  m.colorNode = stage.night ? forest.mul(0.22) : forest;
  if (stage.night) {
    const grid = vec2(positionWorld.x.sub(positionWorld.z).mul(0.07), positionWorld.y.mul(0.1));
    const spot = smoothstep(0.13, 0.03, length(fract(grid).sub(0.5)));
    const id = floor(grid);
    const on = step(0.8, hash(id.x.mul(31).add(id.y.mul(17)).add(9000)));
    const low = smoothstep(75, 15, positionWorld.y);
    m.emissiveNode = color('#ffb469').mul(spot).mul(on).mul(low).mul(1.6);
  }
  const mesh = instanced(geo, m, list.length, (i) =>
    place(list[i][0], 0, list[i][1], i, list[i][2], list[i][3], list[i][2] * 0.7),
  );
  return passes(mesh, {});
}

export class Cones {
  readonly mesh: T.InstancedMesh;
  private readonly p = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly s = new T.Vector3(1, 1, 1);
  constructor(
    private readonly count: number,
    stage: Stage,
  ) {
    const m = new T.MeshStandardNodeMaterial({ roughness: 0.55 });
    const y = positionGeometry.y;
    streetLit(m, mix(color('#e2571e'), color('#f4efe4'), step(0.02, y).mul(step(y, 0.16))), stage);
    const geo = mergeGeometries([
      new T.CylinderGeometry(0.03, 0.15, CONE.height - 0.05, 20).translate(0, 0.025, 0),
      box(0.4, 0.05, 0.4, 0, -CONE.height / 2 + 0.025, 0),
    ]);
    this.mesh = new T.InstancedMesh(geo, m, Math.max(1, count));
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    passes(this.mesh, { shadow: true, reflection: true });
    this.mesh.frustumCulled = false;
    this.mesh.visible = count > 0;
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
