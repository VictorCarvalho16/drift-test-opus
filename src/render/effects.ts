import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  color,
  float,
  fract,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  smoothstep,
  step,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { clamp, type BoxDef, type CarSnapshot, type Detail, type WheelState } from '../contracts';

/** Quanto uma roda solta de fumaça (seco) ou borrifo (molhado), de 0 a 1,3. Roda com mais carga solta mais. */
export function emission(w: WheelState, speed: number, wet: boolean): number {
  if (!w.contact) return 0;
  let heat = clamp((w.peakUse - 1.1) / 2, 0, 1) * clamp((w.slipSpeed - 1.5) / 9, 0, 1);
  // Na água, só rolar já levanta borrifo
  if (wet) heat = Math.max(heat * 0.8, clamp((speed - 5) / 30, 0, 0.45));
  return heat * clamp(w.load / 3300, 0.35, 1.3);
}

/**
 * O custo da fumaça é a área de tela pintada uma por cima da outra, vezes o preço de cada pixel.
 * `rate` acompanha o número de partículas, para nenhuma sumir antes da hora; `rich` é o desenho com ruído.
 */
export const SMOKE: Record<
  Detail,
  { count: number; rate: number; size: number; dense: number; rich: boolean }
> = {
  alta: { count: 700, rate: 1, size: 1, dense: 1, rich: true },
  media: { count: 260, rate: 0.36, size: 0.9, dense: 1.4, rich: true },
  baixa: { count: 90, rate: 0.13, size: 0.75, dense: 2, rich: false },
  desligada: { count: 0, rate: 0, size: 0, dense: 0, rich: false },
};

/** Fumaça no seco, névoa de água no molhado. Número fixo de partículas, reaproveitadas em círculo. */
export class Smoke {
  readonly mesh: T.Mesh;
  private readonly place: T.InstancedBufferAttribute;
  private readonly look: T.InstancedBufferAttribute;
  private readonly vel: Float32Array;
  private readonly age: Float32Array;
  private readonly strength: Float32Array;
  private head = 0;
  private readonly debt = new Float32Array(4);

  private readonly count: number;

  constructor(
    readonly level: Detail,
    private readonly wet: boolean,
  ) {
    // Uma, invisível, quando desligada: atributo vazio não é aceito pela placa
    const count = (this.count = Math.max(1, SMOKE[level].count));
    this.place = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.look = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2);
    this.place.setUsage(T.DynamicDrawUsage);
    this.look.setUsage(T.DynamicDrawUsage);
    this.vel = new Float32Array(count * 3);
    this.age = new Float32Array(count).fill(99);
    this.strength = new Float32Array(count);
    const m = new T.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    const place = instancedBufferAttribute<'vec4'>(this.place, 'vec4');
    const look = instancedBufferAttribute<'vec2'>(this.look, 'vec2');
    m.positionNode = place.xyz;
    // O borrifo é baixo e largo; a fumaça sobe redonda
    const flat = wet ? 0.55 : 1;
    m.scaleNode = vec2(place.w, place.w.mul(flat));
    const puff = SMOKE[level].rich
      ? mx_noise_float(vec3(uv().mul(2.6), look.y))
          .mul(0.55)
          .add(0.6)
      : float(0.6);
    const lit = smoothstep(0.1, 0.9, uv().y);
    m.colorNode = wet
      ? mix(color('#39415c'), color('#8f9cbd'), lit).mul(0.8)
      : mix(color('#a99a94'), color('#ffe3c4'), lit).mul(0.85);
    // Some rente ao chão, para o plano da partícula não aparecer cortado
    const height = place.y.add(uv().y.sub(0.5).mul(place.w).mul(flat));
    m.opacityNode = smoothstep(0.5, 0.05, length(uv().sub(0.5)))
      .mul(smoothstep(0, 0.55, height))
      // e perto da câmera, para não esconder o carro que vem à frente dela
      // (a câmera anda 5,4 m atrás do carro: o que está entre os dois fica mais transparente)
      .mul(smoothstep(1.5, 7, cameraPosition.sub(place.xyz).length()))
      .mul(puff)
      .mul(look.x);
    this.mesh = new T.Mesh(new T.PlaneGeometry(1, 1), m);
    this.mesh.count = count;
    this.mesh.visible = level !== 'desligada';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(s: CarSnapshot, dt: number): void {
    if (this.level === 'desligada') return;
    const spec = SMOKE[this.level];
    if (dt > 0)
      for (let i = 0; i < 4; i++) {
        const w = s.wheels[i];
        const heat = emission(w, s.speed, this.wet);
        this.debt[i] = Math.min(3, this.debt[i] + heat * 95 * spec.rate * dt);
        while (this.debt[i] >= 1) {
          this.debt[i]--;
          this.emit(w, s, heat);
        }
      }
    const drag = Math.exp(-1.7 * dt);
    const size = (this.wet ? 1.8 : 3.6) * spec.size;
    const dense = (this.wet ? 1.35 : 1) * spec.dense;
    for (let i = 0; i < this.count; i++) {
      const life = this.wet ? 0.4 + this.strength[i] * 0.65 : 1.5 + this.strength[i] * 1.6;
      this.age[i] += dt;
      const k = Math.min(1, this.age[i] / life);
      if (k >= 1) {
        this.look.setX(i, 0);
        this.place.setW(i, 0);
        continue;
      }
      const j = i * 3;
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.place.setXYZW(
        i,
        this.place.getX(i) + (this.vel[j] + 0.5) * dt,
        this.place.getY(i) + this.vel[j + 1] * dt * (1 - 0.5 * k),
        this.place.getZ(i) + this.vel[j + 2] * dt,
        0.7 + size * Math.sqrt(k),
      );
      this.look.setX(
        i,
        dense * (0.16 + 0.3 * this.strength[i]) * Math.min(1, k * 12) * (1 - k) * (1 - k * 0.4),
      );
    }
    this.place.needsUpdate = this.look.needsUpdate = true;
  }

  private emit(w: WheelState, s: CarSnapshot, heat: number): void {
    const { x, z } = w.point;
    // A roda joga fumaça e água para trás da direção em que aponta
    const toss = this.wet ? -Math.min(6, w.slipSpeed * 0.45) : -Math.min(5, w.slipSpeed * 0.2);
    const aim = s.heading + w.steer;
    const rise = this.wet ? 0.25 + Math.random() * 0.4 : 0.5 + Math.random() * 0.75;
    const i = (this.head = (this.head + 1) % this.count);
    const r = Math.random;
    this.place.setXYZW(i, x + (r() - 0.5) * 0.35, 0.18, z + (r() - 0.5) * 0.35, 0.7);
    this.look.setY(i, r() * 40);
    this.vel[i * 3] = s.velocity.x * 0.32 + Math.sin(aim) * toss + (r() - 0.5) * 1.5;
    this.vel[i * 3 + 1] = rise;
    this.vel[i * 3 + 2] = s.velocity.z * 0.32 + Math.cos(aim) * toss + (r() - 0.5) * 1.5;
    this.age[i] = 0;
    this.strength[i] = heat;
  }

  clear(): void {
    this.age.fill(99);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as T.Material).dispose();
  }
}

const SEGMENTS = 6000;
const STEP = 0.22;
const HALF_WIDTH = 0.125;

/** Marcas de pneu: faixas em um buffer circular; as mais antigas são substituídas. */
export class SkidMarks {
  readonly mesh: T.Mesh;
  private readonly pos: T.BufferAttribute;
  private readonly dark: T.BufferAttribute;
  private head = 0;
  private readonly last = Array.from({ length: 4 }, () => ({
    on: false,
    x: 0,
    z: 0,
    lx: 0,
    lz: 0,
    rx: 0,
    rz: 0,
    a: 0,
  }));

  constructor(wet: boolean) {
    this.pos = new T.BufferAttribute(new Float32Array(SEGMENTS * 12), 3).setUsage(T.DynamicDrawUsage);
    this.dark = new T.BufferAttribute(new Float32Array(SEGMENTS * 4), 1).setUsage(T.DynamicDrawUsage);
    const index = new Uint32Array(SEGMENTS * 6);
    for (let i = 0; i < SEGMENTS; i++)
      index.set(
        [0, 2, 1, 2, 3, 1].map((k) => i * 4 + k),
        i * 6,
      );
    const g = new T.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('dark', this.dark);
    g.setIndex(new T.BufferAttribute(index, 1));
    const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide });
    m.colorNode = color('#0d0c0d');
    // No molhado a borracha quase não marca
    m.opacityNode = attribute<'float'>('dark', 'float').mul(wet ? 0.3 : 1);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    this.mesh = new T.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  update(s: CarSnapshot): void {
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i];
      const l = this.last[i];
      const a =
        w.contact && w.slipSpeed > 0.8
          ? clamp((w.peakUse - 0.8) / 0.9, 0, 1) * clamp(w.load / 3600, 0.45, 1) * 0.8
          : 0;
      if (a < 0.03) {
        l.on = false;
        continue;
      }
      const dx = w.point.x - l.x;
      const dz = w.point.z - l.z;
      const d = Math.hypot(dx, dz);
      if (l.on && d < STEP) continue;
      // Largura perpendicular ao caminho do pneu
      const nx = l.on ? (dz / d) * HALF_WIDTH : HALF_WIDTH;
      const nz = l.on ? (-dx / d) * HALF_WIDTH : 0;
      const lx = w.point.x + nx;
      const lz = w.point.z + nz;
      const rx = w.point.x - nx;
      const rz = w.point.z - nz;
      if (l.on && d < 3) {
        const k = this.head;
        this.head = (this.head + 1) % SEGMENTS;
        const y = 0.012;
        this.pos.setXYZ(k * 4, l.lx, y, l.lz);
        this.pos.setXYZ(k * 4 + 1, l.rx, y, l.rz);
        this.pos.setXYZ(k * 4 + 2, lx, y, lz);
        this.pos.setXYZ(k * 4 + 3, rx, y, rz);
        this.dark.setX(k * 4, l.a);
        this.dark.setX(k * 4 + 1, l.a);
        this.dark.setX(k * 4 + 2, a);
        this.dark.setX(k * 4 + 3, a);
        this.pos.addUpdateRange(k * 12, 12);
        this.dark.addUpdateRange(k * 4, 4);
        this.pos.needsUpdate = this.dark.needsUpdate = true;
        l.a = a;
      } else l.a = 0;
      l.on = true;
      l.x = w.point.x;
      l.z = w.point.z;
      l.lx = lx;
      l.lz = lz;
      l.rx = rx;
      l.rz = rz;
    }
  }

  /** Apaga todas as marcas. */
  clear(): void {
    this.lift();
    this.dark.clearUpdateRanges();
    (this.dark.array as Float32Array).fill(0);
    this.dark.needsUpdate = true;
  }
  /** Solta as pontas, para não riscar uma linha quando o carro é reposicionado. */
  lift(): void {
    for (const l of this.last) l.on = false;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as T.Material).dispose();
  }
}

/** Borda perto do eixo, borda de dentro e distância desde o começo (m). */
export type Lane = readonly { ax: number; az: number; bx: number; bz: number; s: number }[];

/** Faixas pintadas no chão por onde o jogador deve passar. Bordas cheias e listras: não depende da cor. */
export function createLanes(lanes: readonly Lane[], night: boolean): T.Mesh {
  const pos: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  for (const lane of lanes) {
    const end = lane[lane.length - 1].s;
    lane.forEach((p, i) => {
      const k = pos.length / 3;
      const wide = Math.hypot(p.bx - p.ax, p.bz - p.az);
      pos.push(p.ax, 0.01, p.az, p.bx, 0.01, p.bz);
      // Metros até cada borda da faixa: de lado a lado e de ponta a ponta
      at.push(0, wide, p.s, end, wide, wide, p.s, end);
      if (i > 0) index.push(k - 2, k, k - 1, k, k + 1, k - 1);
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('at', new T.Float32BufferAttribute(at, 4));
  g.setIndex(index);
  const p = attribute<'vec4'>('at', 'vec4');
  const border = min(min(p.x, p.y.sub(p.x)), min(p.z, p.w.sub(p.z)));
  const stripe = step(0.5, fract(p.z.add(p.x).div(2.4)));
  const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide });
  m.colorNode = color('#35c4bd').mul(night ? 1.1 : 0.9);
  m.opacityNode = max(step(border, 0.18).mul(0.95), stripe.mul(night ? 0.55 : 0.42));
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -1;
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** Números pintados no chão, deitados e de frente para quem chega. */
export function createMarks(
  marks: readonly { number: number; x: number; z: number; heading: number }[],
  night: boolean,
): T.Group {
  const group = new T.Group();
  const plane = new T.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2);
  for (const m of marks) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const c = canvas.getContext('2d')!;
    c.beginPath();
    c.arc(64, 64, 58, 0, Math.PI * 2);
    c.fillStyle = '#0c4b4d';
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = '#ffffff';
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = 'bold 84px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(m.number), 64, 70);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicNodeMaterial({ map, transparent: true, depthWrite: false });
    material.color.setScalar(night ? 1.1 : 0.9);
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -2;
    const mesh = new T.Mesh(plane, material);
    mesh.position.set(m.x, 0.015, m.z);
    mesh.rotation.y = m.heading + Math.PI;
    group.add(mesh);
  }
  return group;
}

/** Meio carro (m): até onde a lataria alcança a partir do centro. */
const HALF = { wide: 0.9, long: 2.2 };

/**
 * Onde a lataria encosta: o ponto da parede mais próximo, trazido para o contorno do carro.
 * A física só diz que raspou, e com que velocidade. Nulo sem parede por perto (raspão no chão).
 */
export function contactPoint(solids: readonly BoxDef[], s: CarSnapshot): { x: number; z: number } | null {
  const { x, z } = s.position;
  let best = HALF.long + 0.3;
  let at: { x: number; z: number } | null = null;
  for (const b of solids) {
    if (Math.hypot(x - b.x, z - b.z) > best + (b.w + b.d) / 2) continue;
    const c = Math.cos(b.heading);
    const n = Math.sin(b.heading);
    const px = (x - b.x) * c - (z - b.z) * n;
    const pz = (x - b.x) * n + (z - b.z) * c;
    const qx = clamp(px, -b.w / 2, b.w / 2);
    const qz = clamp(pz, -b.d / 2, b.d / 2);
    const d = Math.hypot(px - qx, pz - qz);
    if (d >= best) continue;
    best = d;
    at = { x: b.x + qx * c + qz * n, z: b.z - qx * n + qz * c };
  }
  if (!at) return null;
  const c = Math.cos(s.heading);
  const n = Math.sin(s.heading);
  const side = clamp((at.x - x) * c - (at.z - z) * n, -HALF.wide, HALF.wide);
  const ahead = clamp((at.x - x) * n + (at.z - z) * c, -HALF.long, HALF.long);
  return { x: x + side * c + ahead * n, z: z - side * n + ahead * c };
}

/** Quantas faíscas este instante pede: raspando, um fio contínuo; batida nova, uma rajada. */
export function sparkCount(scrape: number, hit: number, dt: number): number {
  const drag = scrape > 1 ? Math.min(scrape, 14) * 14 * dt : 0;
  const burst = hit >= 1 ? Math.min(60, hit * 5) : 0;
  return drag + burst;
}

const SPARKS = 160;

/** Faíscas no ponto em que a lataria encosta. Passar rente não solta nada. */
export class Sparks {
  readonly mesh: T.InstancedMesh;
  private readonly at = new Float32Array(SPARKS * 3);
  private readonly vel = new Float32Array(SPARKS * 3);
  private readonly left = new Float32Array(SPARKS);
  private readonly pose = new T.Object3D();
  private head = 0;
  private debt = 0;
  private hits = -1;

  constructor(private readonly solids: readonly BoxDef[]) {
    const material = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    material.color.set('#ff8a2a').multiplyScalar(3);
    this.mesh = new T.InstancedMesh(new T.BoxGeometry(0.012, 0.012, 0.15), material, SPARKS);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.clear();
  }

  update(s: CarSnapshot, dt: number): void {
    if (dt <= 0) return;
    const hit = this.hits >= 0 && s.body.hits > this.hits && !s.body.hitCone ? s.body.hitSpeed : 0;
    this.hits = s.body.hits;
    this.debt += sparkCount(s.body.scrape, hit, dt);
    if (this.debt >= 1) {
      const p = contactPoint(this.solids, s);
      if (p) for (; this.debt >= 1; this.debt--) this.emit(p.x, s.position.y - 0.15, p.z, s);
      else this.debt = 0;
    }
    for (let i = 0; i < SPARKS; i++) {
      const j = i * 3;
      this.left[i] = Math.max(0, this.left[i] - dt);
      this.vel[j + 1] -= 9.8 * dt;
      for (let k = 0; k < 3; k++) this.at[j + k] += this.vel[j + k] * dt;
      if (this.at[j + 1] < 0.02) this.vel[j + 1] = Math.abs(this.vel[j + 1]) * 0.4;
      this.pose.position.set(this.at[j], Math.max(0.02, this.at[j + 1]), this.at[j + 2]);
      this.pose.lookAt(
        this.at[j] + this.vel[j],
        this.at[j + 1] + this.vel[j + 1],
        this.at[j + 2] + this.vel[j + 2],
      );
      this.pose.scale.setScalar(Math.min(1, this.left[i] * 6));
      this.pose.updateMatrix();
      this.mesh.setMatrixAt(i, this.pose.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private emit(x: number, y: number, z: number, s: CarSnapshot): void {
    const i = (this.head = (this.head + 1) % SPARKS);
    const r = Math.random;
    // Do ponto de contato até a traseira: no meio da lateral, o próprio carro as esconderia
    const back = r() * HALF.long;
    const c = Math.cos(s.heading);
    const n = Math.sin(s.heading);
    // Para longe do carro, por cima da mureta
    const away = Math.hypot(x - s.position.x, z - s.position.z) || 1;
    const out = 0.3 + r() * 1.6;
    const ox = ((x - s.position.x) / away) * out;
    const oz = ((z - s.position.z) / away) * out;
    this.at.set([x - n * back, y, z - c * back], i * 3);
    this.vel.set(
      [s.velocity.x * 0.3 + ox + (r() - 0.5), 1 + r() * 3, s.velocity.z * 0.3 + oz + (r() - 0.5)],
      i * 3,
    );
    this.left[i] = 0.3 + r() * 0.4;
  }

  clear(): void {
    this.left.fill(0);
    this.hits = -1;
    this.debt = 0;
    this.pose.scale.setScalar(0);
    this.pose.updateMatrix();
    for (let i = 0; i < SPARKS; i++) this.mesh.setMatrixAt(i, this.pose.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as T.Material).dispose();
  }
}
