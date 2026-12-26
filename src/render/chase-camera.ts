import * as T from 'three/webgpu';
import { clamp, degToRad, radToDeg, type BoxDef, type CarSnapshot } from '../contracts';

export type CameraMode = 'perseguicao' | 'capo' | 'aerea';
const MODES: CameraMode[] = ['perseguicao', 'capo', 'aerea'];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Com a tela em pé, abre o ângulo vertical até caber ao menos este ângulo na horizontal. */
const MIN_WIDE = 44;
const fitFov = (fov: number, aspect: number): number =>
  Math.min(100, Math.max(fov, 2 * radToDeg(Math.atan(Math.tan(degToRad(MIN_WIDE / 2)) / aspect))));
const ease = (halfLife: number, dt: number): number => 1 - Math.pow(0.5, dt / halfLife);

const DISTANCE = 5.4;
/** Folga entre a câmera e a parede (m). */
const CLEARANCE = 0.4;

/** Fração livre do segmento que sai de (x, z) e anda (dx, dz), até a primeira caixa alta. */
export function freeReach(boxes: readonly BoxDef[], x: number, z: number, dx: number, dz: number): number {
  const length = Math.hypot(dx, dz);
  let free = 1;
  for (const b of boxes) {
    const ox = x - b.x;
    const oz = z - b.z;
    if (Math.hypot(ox, oz) > length + (b.w + b.d) / 2 + CLEARANCE) continue;
    const c = Math.cos(b.heading);
    const s = Math.sin(b.heading);
    const px = ox * c - oz * s;
    const pz = ox * s + oz * c;
    const vx = dx * c - dz * s;
    const vz = dx * s + dz * c;
    const hx = b.w / 2 + CLEARANCE;
    const hz = b.d / 2 + CLEARANCE;
    const ax = (-hx - px) / vx;
    const bx = (hx - px) / vx;
    const az = (-hz - pz) / vz;
    const bz = (hz - pz) / vz;
    const enter = Math.max(
      vx === 0 ? (Math.abs(px) < hx ? -Infinity : Infinity) : Math.min(ax, bx),
      vz === 0 ? (Math.abs(pz) < hz ? -Infinity : Infinity) : Math.min(az, bz),
    );
    const leave = Math.min(vx === 0 ? Infinity : Math.max(ax, bx), vz === 0 ? Infinity : Math.max(az, bz));
    if (enter < leave && leave > 0) free = Math.min(free, Math.max(0, enter));
  }
  return free;
}

/** Fica entre a direção do carro e a do movimento, para o ângulo de drift ser legível. Sem tremor. */
export class ChaseCamera {
  mode: CameraMode = 'perseguicao';
  calm = false;
  /** Quanto a câmera antecipa a curva, de 0 (desligado) a 1. */
  anticipate = 0;
  /** Quanto a pista vira logo à frente (rad, positivo para a esquerda); nulo fora de um circuito. */
  ahead: ((x: number, z: number, heading: number, speed: number) => number) | null = null;
  private bend = 0;
  /** Empurrão da câmera nas batidas. Vem desligado. */
  impact = false;
  private kick = 0;
  private hits = -1;
  private yaw = 0;
  private offset = 0;
  private look = 0;
  private fov = 58;
  private free = 1;
  private lift = 0;
  private far = 0;
  private walls: BoxDef[] = [];
  private lows: BoxDef[] = [];
  private readonly target = new T.Vector3();
  private readonly v = new T.Vector3();

  constructor(readonly camera: T.PerspectiveCamera) {}

  /** Prédio encurta a distância. Mureta baixa entre o carro e a câmera só a faz subir. */
  setObstacles(solids: readonly BoxDef[]): void {
    this.walls = solids.filter((b) => b.h > 1.3);
    this.lows = solids.filter((b) => b.h <= 1.3);
  }
  next(): CameraMode {
    this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
    return this.mode;
  }
  snap(heading: number): void {
    this.yaw = heading;
    this.offset = this.look = this.bend = this.kick = 0;
    this.hits = -1;
    this.free = 1;
    this.lift = 0;
    this.far = 0;
  }

  update(car: T.Object3D, s: CarSnapshot, look: number, back: boolean, dt: number): void {
    const share = this.calm ? 0.4 : 0.6;
    const limit = degToRad(this.calm ? 20 : 30);
    const moving = clamp((s.speed - 3) / 5, 0, 1) * (s.forwardSpeed > 0 ? 1 : 0);
    const wanted = clamp(-s.driftAngle * share, -limit, limit) * moving;
    this.offset += (wanted - this.offset) * ease(this.calm ? 0.25 : 0.2, dt);
    this.v.set(0, 0, 1).applyQuaternion(car.quaternion);
    const heading = Math.atan2(this.v.x, this.v.z);
    const turn = wrap(heading - this.yaw) * ease(this.calm ? 0.25 : 0.12, dt);
    const max = degToRad(this.calm ? 60 : 160) * dt;
    this.yaw = wrap(this.yaw + clamp(turn, -max, max));
    this.look += (look * degToRad(60) - this.look) * ease(0.08, dt);
    const wantedFov = this.calm ? 58 : 58 + 7 * clamp(s.speed / 33, 0, 1);
    this.fov += (wantedFov - this.fov) * ease(0.35, dt);

    const cam = this.camera;
    const p = car.position;
    const struck = this.hits >= 0 && s.body.hits > this.hits && !s.body.hitCone;
    this.hits = s.body.hits;
    if (struck && this.impact && !this.calm) this.kick = Math.min(1, s.body.hitSpeed / 12) * 0.35;
    this.kick *= Math.pow(0.5, dt / 0.09);
    const turning = this.anticipate > 0 && this.ahead ? this.ahead(p.x, p.z, heading, s.speed) * moving : 0;
    const most = degToRad(this.calm ? 12 : 22);
    // Lenta de propósito: na troca de lado a câmera atravessa sem tranco
    this.bend += (clamp(turning * 0.45, -most, most) * this.anticipate - this.bend) * ease(0.45, dt);
    if (this.mode === 'aerea') {
      cam.position.set(p.x, 34, p.z - 0.01);
      cam.up.set(0, 0, 1);
      cam.lookAt(p.x, 0, p.z);
    } else if (this.mode === 'capo') {
      cam.up.set(0, 1, 0);
      // Em pé a tela mostra mais para baixo: avança e levanta o olhar, senão o motor cobre a pista
      const tall = clamp((1 - cam.aspect) * 2, 0, 1);
      cam.position.copy(this.v.set(0, 0.62, 0.55 + 0.45 * tall).applyQuaternion(car.quaternion)).add(p);
      const a = heading + this.offset * 0.65 + this.look + (back ? Math.PI : 0);
      this.target.set(
        cam.position.x + Math.sin(a) * 10,
        cam.position.y - 0.6 + 1.8 * tall,
        cam.position.z + Math.cos(a) * 10,
      );
      cam.lookAt(this.target);
    } else {
      cam.up.set(0, 1, 0);
      const a = this.yaw + this.offset + this.bend + this.look + (back ? Math.PI : 0);
      // Em pé a tela é estreita: afasta conforme o carro fica de lado, para ele caber inteiro
      const narrow = clamp((1 - cam.aspect) * 2, 0, 1);
      this.far += (narrow * Math.abs(Math.sin(heading - a)) - this.far) * ease(0.25, dt);
      const reach = DISTANCE * (1 + 0.45 * this.far);
      const dx = -Math.sin(a) * reach;
      const dz = -Math.cos(a) * reach;
      const free = freeReach(this.walls, p.x, p.z, dx, dz);
      // Encurta na hora e volta aos poucos; perto do carro, sobe para continuar vendo a pista
      this.free = free < this.free ? free : this.free + (free - this.free) * ease(0.3, dt);
      const over = 1 - freeReach(this.lows, p.x, p.z, dx, dz);
      this.lift += (Math.max((1 - this.free) * 1.7, over * 1.5) - this.lift) * ease(0.15, dt);
      // Um só avanço e volta, na direção do carro: empurrão, não tremor
      const push = 1 - this.kick / reach;
      cam.position.set(p.x + dx * this.free * push, p.y + 1.35 + this.lift, p.z + dz * this.free * push);
      this.target.set(p.x + Math.sin(a) * 2, p.y + 0.42, p.z + Math.cos(a) * 2);
      cam.lookAt(this.target);
    }
    const fov = fitFov(this.fov, cam.aspect);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
