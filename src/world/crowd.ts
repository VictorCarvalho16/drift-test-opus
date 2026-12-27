import * as T from 'three/webgpu';
import {
  atan,
  attribute,
  clamp,
  cos,
  Fn,
  length,
  normalLocal,
  positionLocal,
  sin,
  smoothstep,
  vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './kit';
import { passes, sceneTime, streetLit, type Stage } from './stage';

export interface Person {
  x: number;
  z: number;
  /** Para onde o corpo aponta: a pista. */
  yaw: number;
}

type V = [number, number, number];
const SKIN = ['#f0c8a6', '#d9a57d', '#b87d55', '#8d5a3a', '#5f3b27'];
const HAIR = ['#1d1613', '#2c1e17', '#4a3021', '#7d5a37', '#8f8b86'];
const SHIRT = ['#d9d4c8', '#b8402f', '#1f7f83', '#2f4a6d', '#d99a3a', '#3b3d40', '#7f9a6a', '#c98a92'];
const PANTS = ['#2b3442', '#3d4650', '#5a5145', '#22252a', '#8b7d66'];
const HOOD = ['#26292d', '#8f2f2a', '#1f5f66', '#c9b98f'];

/** Quanto a parte acompanha o carro com o olhar, e quanto acena. */
interface Part {
  geo: T.BufferGeometry;
  tone: string;
  turn: number;
  wave?: number;
}
const UP = new T.Vector3(0, 1, 0);
function limb(a: V, b: V, ra: number, rb: number): T.BufferGeometry {
  const from = new T.Vector3(...a);
  const dir = new T.Vector3(...b).sub(from);
  const len = dir.length();
  const r = (ra + rb) / 2;
  return new T.CapsuleGeometry(r, len, 1, 5)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, dir.normalize()))
    .translate(...from.addScaledVector(dir, len / 2).toArray());
}
const ball = (at: V, x: number, y: number, z: number, detail = 7): T.BufferGeometry =>
  new T.SphereGeometry(1, detail, detail > 5 ? 5 : 3).scale(x, y, z).translate(...at);

function body(rnd: () => number, wet: boolean): Part[] {
  const pick = (list: string[]): string => list[Math.floor(rnd() * list.length)];
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const shirt = pick(wet ? [...HOOD, ...SHIRT] : SHIRT);
  const pants = pick(PANTS);
  const shorts = !wet && rnd() < 0.4;
  const umbrella = wet && rnd() < 0.45;
  const pose = umbrella ? 0 : Math.floor(rnd() * 5);
  const sleeve = wet ? shirt : skin;
  const out: Part[] = [];
  const add = (geo: T.BufferGeometry, tone: string, turn: number, wave = 0): number =>
    out.push({ geo, tone, turn, wave });
  for (const s of [-1, 1]) {
    const foot = s * (0.1 + rnd() * 0.04);
    add(limb([s * 0.085, 0.9, 0], [foot, 0.48, 0.02], 0.085, 0.068), pants, 0);
    add(limb([foot, 0.48, 0.02], [foot, 0.1, -0.01], 0.056, 0.042), shorts ? skin : pants, 0);
    add(ball([foot, 0.045, 0.05], 0.047, 0.045, 0.13, 5), '#2a2826', 0);
  }
  add(ball([0, 0.93, 0], 0.165, 0.12, 0.115), pants, 0.2);
  const chest = new T.CylinderGeometry(0.195, 0.155, 0.46, 8, 1, true).scale(1, 1, 0.6).translate(0, 1.18, 0);
  add(chest, shirt, 0.45);
  add(ball([0, 1.41, 0], 0.2, 0.085, 0.112), shirt, 0.45);
  add(limb([0, 1.42, 0], [0, 1.55, 0.015], 0.05, 0.05), skin, 0.6);
  add(ball([0, 1.64, 0.02], 0.078, 0.112, 0.094), skin, 1);
  if (wet && !umbrella && rnd() < 0.6) add(ball([0, 1.65, -0.012], 0.098, 0.128, 0.104), shirt, 1);
  else {
    add(ball([0, 1.675, -0.008], 0.087, 0.098, 0.1), hair, 1);
    if (rnd() < 0.35) add(ball([0, 1.52, -0.065], 0.075, 0.15, 0.045), hair, 0.85);
  }
  const arm = (s: number, elbow: V, hand: V, wave = 0): void => {
    const at: V = [s * 0.2, 1.4, 0];
    add(limb(at, elbow, 0.052, 0.044), shirt, 0.45, wave * 0.3);
    add(limb(elbow, hand, 0.038, 0.03), sleeve, 0.45, wave);
    add(ball(hand, 0.036, 0.05, 0.03, 5), skin, 0.45, wave);
  };
  const down = (s: number): void => arm(s, [s * 0.265, 1.13, -0.03], [s * 0.26, 0.86, 0.05]);
  if (umbrella) {
    down(-1);
    arm(1, [0.27, 1.14, 0.04], [0.16, 1.25, 0.26]);
    add(limb([0.16, 1.2, 0.26], [0.1, 2.08, 0.16], 0.01, 0.01), '#33363a', 0.45);
    add(
      new T.SphereGeometry(0.62, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.42)
        .scale(1, 0.62, 1)
        .translate(0.08, 1.7, 0.12),
      pick([...HOOD, '#24272b', '#24272b']),
      0.45,
    );
  } else if (pose === 1) {
    // Filmando com o telefone
    for (const s of [-1, 1]) arm(s, [s * 0.24, 1.22, 0.16], [s * 0.05, 1.5, 0.33]);
    add(new T.BoxGeometry(0.16, 0.085, 0.012).translate(0, 1.55, 0.35), '#15171a', 0.45);
  } else if (pose === 2) {
    down(-1);
    arm(1, [0.33, 1.58, 0.04], [0.3, 1.88, 0.07], 1);
  } else if (pose === 3) {
    // Braços cruzados
    arm(-1, [-0.25, 1.16, 0.06], [0.1, 1.2, 0.17]);
    arm(1, [0.25, 1.15, 0.06], [-0.1, 1.17, 0.15]);
  } else if (pose === 4) {
    down(1);
    arm(-1, [-0.36, 1.17, -0.02], [-0.17, 1.0, 0.09]);
  } else for (const s of [-1, 1]) down(s);
  return out;
}

const fill = (n: number, values: number[]): T.Float32BufferAttribute => {
  const a = new Float32Array(n * values.length);
  for (let i = 0; i < n; i++) a.set(values, i * values.length);
  return new T.Float32BufferAttribute(a, values.length);
};

/** Um grupo numa malha só. Cada pessoa é guardada na origem, e o material a leva ao lugar. */
function group(people: readonly Person[], rnd: () => number, wet: boolean): T.BufferGeometry {
  const c = new T.Color();
  const parts: T.BufferGeometry[] = [];
  for (const p of people) {
    const size = 0.92 + rnd() * 0.14;
    const phase = rnd() * 6.28;
    for (const { geo, tone, turn, wave } of body(rnd, wet)) {
      const n = geo.attributes.position.count;
      geo.deleteAttribute('uv');
      geo.scale(size, size, size);
      geo.setAttribute('tone', fill(n, c.set(tone).toArray()));
      geo.setAttribute('stand', fill(n, [p.x, p.z, p.yaw, phase]));
      geo.setAttribute('act', fill(n, [turn, wave ?? 0]));
      parts.push(geo);
    }
  }
  const geometry = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  // O descarte fora da tela precisa do lugar de verdade
  const area = new T.Box3();
  for (const p of people) area.expandByPoint(new T.Vector3(p.x, 1, p.z));
  geometry.boundingSphere = area.getBoundingSphere(new T.Sphere());
  geometry.boundingSphere.radius += 2;
  return geometry;
}

const GROUPS = 3;
/** Quem assiste, parado atrás da barreira. O olhar segue o carro que passa perto. */
export function createCrowd(people: readonly Person[], stage: Stage): T.Group {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.85, side: T.DoubleSide });
  m.positionNode = Fn(() => {
    const stand = attribute<'vec4'>('stand', 'vec4');
    const act = attribute<'vec2'>('act', 'vec2');
    const to = stage.car.xy.sub(stand.xy);
    const [s, k] = [sin(stand.z), cos(stand.z)];
    const ahead = to.x.mul(s).add(to.y.mul(k));
    const side = to.x.mul(k).sub(to.y.mul(s));
    const far = length(to);
    // Longe, ou com o carro nas costas, volta a olhar para a frente
    const care = smoothstep(75, 45, far).mul(smoothstep(-0.9, -0.2, ahead.div(far.max(0.1))));
    const look = clamp(atan(side, ahead), -1.25, 1.25).mul(care);
    const idle = sin(sceneTime.mul(0.8).add(stand.w));
    const turn = stand.z.add(look.mul(act.x)).add(idle.mul(act.x).mul(0.06)).toVar();
    const p = positionLocal.toVar();
    const wave = sin(sceneTime.mul(5).add(stand.w)).mul(act.y);
    p.x.addAssign(wave.mul(p.y.sub(1.4)).mul(0.28));
    p.x.addAssign(idle.mul(0.012).mul(p.y));
    const spin = (v: typeof p): T.Node<'vec3'> =>
      vec3(v.x.mul(cos(turn)).add(v.z.mul(sin(turn))), v.y, v.z.mul(cos(turn)).sub(v.x.mul(sin(turn))));
    normalLocal.assign(spin(normalLocal as unknown as typeof p));
    return spin(p).add(vec3(stand.x, 0.06, stand.y));
  })();
  const tone = attribute<'vec3'>('tone', 'vec3');
  streetLit(m, stage.night ? tone.mul(0.7) : tone, stage);
  const g = new T.Group();
  const rnd = seeded(8123);
  // A lista segue a pista: fatias dela são vizinhas no chão
  const size = Math.ceil(people.length / GROUPS);
  for (let i = 0; i < people.length; i += size)
    g.add(new T.Mesh(group(people.slice(i, i + size), rnd, stage.night), m));
  return passes(g, { shadow: stage.quality !== 'baixo', reflection: stage.quality === 'alto' });
}
