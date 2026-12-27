import * as T from 'three/webgpu';
import {
  cameraProjectionMatrix,
  color,
  mix,
  modelViewMatrix,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  vec4,
} from 'three/tsl';
import {
  clamp,
  degToRad,
  TOE_ZOOM,
  type Backend,
  type BoxDef,
  type CarDims,
  type ParamId,
  type SetupParams,
} from '../contracts';
import { freeReach } from './chase-camera';

type Part =
  | 'motor'
  | 'cambio'
  | 'cardan'
  | 'diferencial'
  | 'rodasD'
  | 'rodasT'
  | 'molasD'
  | 'molasT'
  | 'barraD'
  | 'barraT'
  | 'freiosD'
  | 'freiosT'
  | 'cambagemD'
  | 'cambagemT'
  | 'caster'
  | 'convergenciaD'
  | 'convergenciaT'
  | 'altura'
  | 'peso';

/** De onde olhar: ângulo em volta do carro (0 na frente, 90 no lado esquerdo), altura, alvo e raio visível (m). */
interface Shot {
  parts: readonly Part[];
  yaw: number;
  pitch: number;
  /** x, y e z a partir do chão, no meio do entre-eixos. */
  at: readonly [number, number, number];
  radius: number;
}
const AXLE = 1.33;
const WHOLE: Shot = { parts: [], yaw: 40, pitch: 12, at: [0, 0.55, 0], radius: 2.5 };
/** Peças das duas pontas ao mesmo tempo. */
const BOTH: Shot = { parts: [], yaw: 55, pitch: 26, at: [0, 0.4, 0], radius: 2.3 };

const engine: Shot = { parts: ['motor'], yaw: 30, pitch: 30, at: [0, 0.6, 1.3], radius: 1.35 };
const gearbox: Shot = { parts: ['cambio'], yaw: 70, pitch: 28, at: [0, 0.45, 0.4], radius: 1.8 };
const wheel = (part: Part, front: boolean): Shot => ({
  parts: [part],
  yaw: front ? 42 : 138,
  pitch: 12,
  at: [0.4, 0.4, front ? AXLE : -AXLE],
  radius: 1.35,
});
const top = (part: Part, front: boolean): Shot => ({
  parts: [part],
  yaw: front ? 0 : 180,
  pitch: 62,
  at: [0, 0.3, front ? AXLE : -AXLE],
  radius: 1.45,
});
const end = (part: Part, front: boolean, pitch: number): Shot => ({
  parts: [part],
  yaw: front ? 12 : 168,
  pitch,
  at: [0, 0.45, front ? AXLE : -AXLE],
  radius: 1.2,
});
const dampers: Shot = { ...BOTH, parts: ['molasD', 'molasT'] };

export const SHOTS: Record<ParamId, Shot> = {
  powerCv: engine,
  turbo: engine,
  diff: { ...end('diferencial', false, 14), yaw: 155 },
  finalDrive: { parts: ['diferencial', 'cardan'], yaw: 130, pitch: 24, at: [0, 0.4, -0.8], radius: 1.7 },
  gear1: gearbox,
  gear2: gearbox,
  gear3: gearbox,
  gear4: gearbox,
  gear5: gearbox,
  compoundFront: wheel('rodasD', true),
  compoundRear: wheel('rodasT', false),
  pressureFront: wheel('rodasD', true),
  pressureRear: wheel('rodasT', false),
  steerLockDeg: { ...end('rodasD', true, 30), radius: 1.5 },
  ackermann: top('rodasD', true),
  camberFrontDeg: { ...end('cambagemD', true, 5), yaw: 0 },
  camberRearDeg: { ...end('cambagemT', false, 5), yaw: 180 },
  casterDeg: { parts: ['caster'], yaw: 90, pitch: 5, at: [0.8, 0.42, AXLE], radius: 0.9 },
  toeFrontDeg: top('convergenciaD', true),
  toeRearDeg: top('convergenciaT', false),
  springFront: end('molasD', true, 26),
  springRear: end('molasT', false, 26),
  arbFront: end('barraD', true, 22),
  arbRear: end('barraT', false, 22),
  bumpZeta: dampers,
  reboundZeta: dampers,
  rideHeightMm: { parts: ['altura'], yaw: 90, pitch: 3, at: [0.9, 0.4, 0], radius: 1.9 },
  brakeBias: { ...BOTH, parts: ['freiosD', 'freiosT'], pitch: 14 },
  handbrakeTorque: wheel('freiosT', false),
  massKg: { parts: ['peso'], yaw: 65, pitch: 14, at: [0, 0.5, 0], radius: 2.4 },
  frontWeight: { parts: ['peso'], yaw: 90, pitch: 6, at: [0, 0.5, 0], radius: 2.4 },
};

/** Vários ajustes juntos: soma as peças e, se elas ficam em pontas diferentes, mostra o carro todo. */
export function shotFor(ids: readonly ParamId[]): Shot {
  if (!ids.length) return WHOLE;
  const shots = ids.map((id) => SHOTS[id]);
  const parts = [...new Set(shots.flatMap((s) => s.parts))];
  const apart = shots.some((s) => Math.abs(s.at[2] - shots[0].at[2]) > 1);
  return { ...(apart ? BOTH : shots[0]), parts };
}

export interface GarageLook {
  /** Ajustes em destaque. */
  focus: readonly ParamId[];
  setup: SetupParams;
  /** Parte livre da tela, sem o painel: fração da largura e da altura. */
  free: readonly [number, number];
  /** Sem deslizar de uma vista para outra. */
  calm: boolean;
}

const FOV = 42;
const PITCH: readonly [number, number] = [2, 80];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Destaque das peças do carro e câmera que gira em volta dele, para a tela de Ajustes. */
export class Garage {
  private readonly parts = new Map<Part, T.Object3D[]>();
  /** Peças desenhadas aqui: chão em y = 0, meio do entre-eixos em z = 0. */
  private readonly kit = new T.Group();
  private readonly glow: T.MeshBasicNodeMaterial;
  private readonly guide: T.MeshBasicNodeMaterial;
  private readonly own: T.BufferGeometry[] = [];
  private readonly sticks: {
    mesh: T.Mesh;
    kind: 'camber' | 'caster' | 'toe';
    front: boolean;
    side: 1 | -1;
  }[] = [];
  private gauge!: T.Mesh;
  private ball!: T.Mesh;
  private shot = WHOLE;
  private fresh = true;
  private yaw = 0;
  private pitch = 0;
  private distance = 5;
  private readonly at = new T.Vector3();
  private readonly goal = new T.Vector3();
  /** Quanto a pessoa girou, em cima da vista da peça (rad). */
  private readonly spin = { yaw: 0, pitch: 0 };

  constructor(
    private readonly car: T.Object3D,
    private readonly dims: CarDims,
    backend: Backend,
  ) {
    this.glow = this.xray(backend, '#009c8f', '#7df5e6');
    this.guide = this.xray(backend, '#e9e4d8', '#ffffff');
    this.fromModel();
    this.draw();
    car.add(this.kit);
    this.highlight([]);
  }

  /** Desenha por cima da lataria, mas a peça continua escondendo a própria parte de trás. */
  private xray(backend: Backend, face: string, edge: string): T.MeshBasicNodeMaterial {
    const m = new T.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0.94,
      side: T.DoubleSide,
      fog: false,
    });
    const facing = normalView.dot(positionViewDirection).abs();
    m.colorNode = mix(color(edge), color(face), facing.mul(1.6).clamp(0, 1)).mul(
      // Luz fingida, de cima: sem ela a peça vira uma mancha lisa
      normalWorld.y.mul(0.35).add(facing.mul(0.5)).add(0.18),
    );
    const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1));
    // Encolhe a profundidade para uma faixa fina, na frente de tudo. A faixa começa em 0 ou em −w
    const near = 0.02;
    const z = backend === 'webgpu' ? clip.z.mul(near) : clip.z.add(clip.w).mul(near).sub(clip.w);
    m.vertexNode = vec4(clip.x, clip.y, z, clip.w);
    m.forceSinglePass = true;
    return m;
  }

  private add(part: Part, o: T.Object3D): void {
    const list = this.parts.get(part);
    if (list) list.push(o);
    else this.parts.set(part, [o]);
  }

  private overlay(part: Part, name: string, end: 0 | 1 | -1 = 0): void {
    const source = this.car.getObjectByName(name) as T.Mesh | undefined;
    if (!source?.isMesh || !source.parent) throw new Error(`O modelo do carro não tem a peça "${name}".`);
    const g = end ? half(source.geometry, end) : source.geometry;
    if (end) this.own.push(g);
    const copy = new T.Mesh(g, this.glow);
    copy.position.copy(source.position);
    copy.quaternion.copy(source.quaternion);
    copy.scale.copy(source.scale);
    copy.renderOrder = 20;
    source.parent.add(copy);
    this.add(part, copy);
  }

  private fromModel(): void {
    this.overlay('motor', 'Body_Engine1');
    this.overlay('motor', 'Body_Engine2');
    this.overlay('molasD', 'Body_Shock_Absorber', 1);
    this.overlay('molasT', 'Body_Shock_Absorber', -1);
    for (const [end, axle] of [
      ['Front', 'D'],
      ['Rear', 'T'],
    ] as const)
      for (const side of ['L', 'R']) {
        this.overlay(`rodas${axle}`, `Tyre${end}${side}`);
        this.overlay(`freios${axle}`, `Disc${end}${side}`);
        this.overlay(`freios${axle}`, `Caliper${end}${side}`);
      }
  }

  private piece(part: Part | null, g: T.BufferGeometry, m = this.glow): T.Mesh {
    this.own.push(g);
    const mesh = new T.Mesh(g, m);
    mesh.renderOrder = m === this.guide ? 19 : 20;
    this.kit.add(mesh);
    if (part) this.add(part, mesh);
    return mesh;
  }

  /** O modelo não tem estas peças: formas simples, no lugar em que ficariam. */
  private draw(): void {
    const { track, wheelbase, wheelRadius: r } = this.dims;
    const front = wheelbase / 2;
    const x = track / 2;
    const along = (g: T.BufferGeometry, y: number, z: number): T.BufferGeometry =>
      g.rotateX(Math.PI / 2).translate(0, y, z);
    // Câmbio atrás do motor, cardã no meio, diferencial entre as rodas de trás
    this.piece('cambio', along(new T.CylinderGeometry(0.2, 0.2, 0.14, 24), 0.4, 0.82));
    this.piece('cambio', along(new T.CylinderGeometry(0.17, 0.1, 0.62, 24), 0.38, 0.44));
    this.piece('cardan', along(new T.CylinderGeometry(0.04, 0.04, front, 16), 0.36, -front / 2 + 0.1));
    this.piece('diferencial', new T.SphereGeometry(0.16, 24, 16).scale(1, 1, 1.1).translate(0, r, -front));
    this.piece(
      'diferencial',
      new T.CylinderGeometry(0.03, 0.03, track - 0.2, 12).rotateZ(Math.PI / 2).translate(0, r, -front),
    );
    for (const [part, z, dir] of [
      ['barraD', front, 1],
      ['barraT', -front, -1],
    ] as const) {
      const path = new T.CatmullRomCurve3(
        [
          [-x + 0.18, 0.3, z],
          [-x + 0.24, 0.27, z + dir * 0.26],
          [-0.3, 0.25, z + dir * 0.3],
          [0.3, 0.25, z + dir * 0.3],
          [x - 0.24, 0.27, z + dir * 0.26],
          [x - 0.18, 0.3, z],
        ].map(([a, b, c]) => new T.Vector3(a, b, c)),
        false,
        'catmullrom',
        0.2,
      );
      this.piece(part, new T.TubeGeometry(path, 48, 0.026, 10));
    }
    for (const isFront of [true, false])
      for (const side of [1, -1] as const) {
        const z = isFront ? front : -front;
        const tilt = isFront ? 'cambagemD' : 'cambagemT';
        const ahead = isFront ? 0.42 : -0.42;
        const stick = (part: Part, kind: 'camber' | 'caster' | 'toe', px: number, pz: number): void => {
          const flat = kind === 'toe';
          const make = (): T.BufferGeometry => {
            const g = new T.CylinderGeometry(0.012, 0.012, flat ? 1.5 : 1, 8);
            return flat ? g.rotateX(Math.PI / 2) : g;
          };
          const y = flat ? 0.02 : r;
          // Linha clara: a roda reta. Linha colorida: o ajuste
          this.piece(part, make(), this.guide).position.set(px, y, pz);
          const mesh = this.piece(part, make());
          mesh.position.set(px, y, pz);
          this.sticks.push({ mesh, kind, front: isFront, side });
        };
        stick(tilt, 'camber', side * x, z + ahead);
        this.overlay(tilt, `Tyre${isFront ? 'Front' : 'Rear'}${side > 0 ? 'L' : 'R'}`);
        if (isFront) stick('caster', 'caster', side * (x + 0.17), z);
        const toe = isFront ? 'convergenciaD' : 'convergenciaT';
        stick(toe, 'toe', side * x, z);
        this.overlay(toe, `Tyre${isFront ? 'Front' : 'Rear'}${side > 0 ? 'L' : 'R'}`);
      }
    const bar = new T.BoxGeometry(0.03, 0.012, 1.5);
    this.piece('altura', bar.clone().translate(x + 0.12, 0.006, 0), this.guide);
    this.gauge = this.piece('altura', bar.translate(x + 0.12, 0, 0));
    this.piece('peso', along(new T.CylinderGeometry(0.012, 0.012, wheelbase, 8), r, 0), this.guide);
    this.ball = this.piece('peso', new T.SphereGeometry(0.11, 24, 16));
  }

  private highlight(parts: readonly Part[]): void {
    for (const [name, list] of this.parts) for (const o of list) o.visible = parts.includes(name);
  }

  /** As peças desenhadas acompanham o ajuste, como as rodas. */
  private fit(p: SetupParams, cgHeight: number): void {
    // O carro tem a origem no centro de gravidade
    const back = this.dims.wheelbase * (p.frontWeight - 0.5);
    this.kit.position.set(0, -cgHeight, -back);
    this.ball.position.set(0, cgHeight, back);
    this.gauge.position.y = p.rideHeightMm / 1000;
    for (const { mesh, kind, front, side } of this.sticks) {
      if (kind === 'camber') mesh.rotation.z = -side * degToRad(front ? p.camberFrontDeg : p.camberRearDeg);
      else if (kind === 'caster') mesh.rotation.x = -degToRad(p.casterDeg);
      else mesh.rotation.y = -side * TOE_ZOOM * degToRad(front ? p.toeFrontDeg : p.toeRearDeg);
    }
  }

  open(): void {
    this.fresh = true;
    this.shot = WHOLE;
    this.spin.yaw = this.spin.pitch = 0;
  }
  close(): void {
    this.highlight([]);
  }
  /** Gira a câmera (graus). */
  turn(yaw: number, pitch: number): void {
    this.spin.yaw += degToRad(yaw);
    this.spin.pitch += degToRad(pitch);
  }

  /** Devolve verdadeiro enquanto a câmera ainda está andando. */
  update(
    look: GarageLook,
    cgHeight: number,
    camera: T.PerspectiveCamera,
    solids: readonly BoxDef[],
    dt: number,
  ): boolean {
    this.fit(look.setup, cgHeight);
    const shot = shotFor(look.focus);
    if (shot.parts.join() !== this.shot.parts.join() || shot.yaw !== this.shot.yaw || this.fresh) {
      this.highlight(shot.parts);
      this.spin.yaw = this.spin.pitch = 0;
    }
    this.shot = shot;
    if (Math.abs(camera.fov - FOV) > 0.01) {
      camera.fov = FOV;
      camera.updateProjectionMatrix();
    }
    const base = degToRad(shot.pitch);
    const [low, high] = PITCH;
    this.spin.pitch = clamp(this.spin.pitch, degToRad(low) - base, degToRad(high) - base);
    const heading = 2 * Math.atan2(this.car.quaternion.y, this.car.quaternion.w);
    const yaw = heading + degToRad(shot.yaw) + this.spin.yaw;
    const pitch = base + this.spin.pitch;
    // O raio pedido cabe no espaço que o painel deixa livre
    const tall = Math.tan(degToRad(FOV / 2));
    const distance = Math.max(
      shot.radius / (tall * camera.aspect * look.free[0]),
      (shot.radius * 0.62) / (tall * look.free[1]),
    );
    const s = Math.sin(heading);
    const c = Math.cos(heading);
    // O alvo parte do meio do entre-eixos, e não do centro de gravidade
    const z = shot.at[2] - this.dims.wheelbase * (look.setup.frontWeight - 0.5);
    const p = this.car.position;
    this.goal.set(p.x + shot.at[0] * c + z * s, shot.at[1], p.z - shot.at[0] * s + z * c);

    const k = this.fresh || look.calm ? 1 : 1 - Math.pow(0.5, dt / 0.11);
    this.fresh = false;
    const turn = wrap(yaw - this.yaw);
    this.yaw = wrap(this.yaw + turn * k);
    this.pitch += (pitch - this.pitch) * k;
    this.distance += (distance - this.distance) * k;
    this.at.lerp(this.goal, k);

    const flat = Math.cos(this.pitch) * this.distance;
    const dx = Math.sin(this.yaw) * flat;
    const dz = Math.cos(this.yaw) * flat;
    const reach = freeReach(solids, this.at.x, this.at.z, dx, dz);
    camera.up.set(0, 1, 0);
    camera.position.set(
      this.at.x + dx * reach,
      Math.max(0.2, this.at.y + Math.sin(this.pitch) * this.distance),
      this.at.z + dz * reach,
    );
    camera.lookAt(this.at);
    return (
      k < 1 &&
      Math.abs(turn) + Math.abs(pitch - this.pitch) + Math.abs(distance - this.distance) * 0.2 > 0.002
    );
  }

  dispose(): void {
    this.kit.removeFromParent();
    for (const list of this.parts.values()) for (const o of list) o.removeFromParent();
    for (const g of this.own) g.dispose();
    this.glow.dispose();
    this.guide.dispose();
  }
}

/** Só os triângulos da frente (1) ou de trás (−1) de uma malha que junta as duas pontas. */
function half(g: T.BufferGeometry, end: 1 | -1): T.BufferGeometry {
  const p = g.getAttribute('position');
  const index: number[] = [];
  const n = g.index?.count ?? p.count;
  const id = (i: number): number => g.index?.getX(i) ?? i;
  for (let i = 0; i < n; i += 3) if (p.getZ(id(i)) * end > 0) index.push(id(i), id(i + 1), id(i + 2));
  const out = new T.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.setIndex(index);
  return out;
}
