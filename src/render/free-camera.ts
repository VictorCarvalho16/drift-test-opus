import * as T from 'three/webgpu';
import { clamp, degToRad, PHOTO_ZOOM, radToDeg, type BoxDef, type FlyControls } from '../contracts';

/** Quanto a câmera pode se afastar do carro no plano, e as alturas permitidas (m). */
export const FLY_RANGE = 30;
export const FLY_HEIGHT: readonly [number, number] = [0.2, 36];
/** Folga até paredes e prédios (m): mais perto que isto a lente corta a superfície. */
const GAP = 0.3;
/** Começa devagar, para ajustar o quadro, e acelera com a tecla segurada (m/s e s). */
const SPEED: readonly [number, number] = [2, 9];
const RAMP = 1.2;
const TURN = degToRad(70);
const STEEPEST = degToRad(88);
/** Lente que vale zoom 1: meia abertura vertical. */
const NORMAL = Math.tan(degToRad(58 / 2));

const inside = (b: BoxDef, x: number, y: number, z: number): boolean => {
  if (y > b.h + GAP) return false;
  const dx = x - b.x;
  const dz = z - b.z;
  const c = Math.cos(b.heading);
  const s = Math.sin(b.heading);
  return Math.abs(dx * c - dz * s) < b.w / 2 + GAP && Math.abs(dx * s + dz * c) < b.d / 2 + GAP;
};

/** Câmera solta do modo foto. Parte de onde a câmera do jogo está e não sai de perto do carro. */
export class FreeCamera {
  private yaw: number;
  private pitch: number;
  private held = 0;
  /** O primeiro quadro é igual ao da câmera do jogo: nada mudou ainda. */
  private dirty = false;
  private readonly v = new T.Vector3();

  constructor(
    private readonly camera: T.PerspectiveCamera,
    private readonly car: Readonly<T.Vector3>,
    private readonly solids: readonly BoxDef[],
  ) {
    const d = camera.getWorldDirection(this.v);
    this.yaw = Math.atan2(d.x, d.z);
    this.pitch = Math.asin(clamp(d.y, -1, 1));
    this.aim();
    this.dirty = false;
  }

  get zoom(): number {
    return NORMAL / Math.tan(degToRad(this.camera.fov / 2));
  }
  set zoom(z: number) {
    this.camera.fov = 2 * radToDeg(Math.atan(NORMAL / clamp(z, ...PHOTO_ZOOM)));
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Teclas e analógicos. Devolve verdadeiro se a imagem mudou desde a última chamada. */
  update(c: FlyControls, dt: number): boolean {
    const size = Math.hypot(c.right, c.up, c.forward);
    this.held = size > 0 ? this.held + dt : 0;
    if (size > 0) {
      const speed = SPEED[0] + (SPEED[1] - SPEED[0]) * Math.min(1, this.held / RAMP);
      const step = (speed * dt) / Math.max(1, size);
      this.move(c.right * step, c.up * step, c.forward * step);
    }
    if (c.zoom !== 0) this.zoom *= Math.pow(2, c.zoom * dt * 1.2);
    // Com zoom, o mesmo toque gira menos: o quadro anda na mesma velocidade
    const turn = (TURN * dt) / Math.max(1, this.zoom);
    if (c.yaw !== 0 || c.pitch !== 0) this.turn(c.yaw * turn, c.pitch * turn);
    const changed = this.dirty;
    this.dirty = false;
    return changed;
  }

  /** Arrasto de um dedo ou do mouse, em pixels: a cena acompanha o ponteiro. */
  drag(dx: number, dy: number, screen: number): void {
    const k = this.perPixel(screen);
    this.turn(dx * k, dy * k);
  }
  /** Dois dedos: arrastar leva a câmera para os lados e para cima, e abrir os dedos aproxima. */
  slide(dx: number, dy: number, spread: number, screen: number): void {
    const near = clamp(this.camera.position.distanceTo(this.car), 2, 15);
    const k = this.perPixel(screen) * near;
    this.move(-dx * k, dy * k, spread * k);
  }

  private perPixel(screen: number): number {
    return (2 * NORMAL) / this.zoom / screen;
  }
  private turn(yaw: number, pitch: number): void {
    this.yaw += yaw;
    this.pitch += pitch;
    this.aim();
  }
  private aim(): void {
    this.pitch = clamp(this.pitch, -STEEPEST, STEEPEST);
    const { camera, yaw, pitch } = this;
    const flat = Math.cos(pitch);
    camera.up.set(0, 1, 0);
    camera.lookAt(
      this.v.set(Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat).add(camera.position),
    );
    this.dirty = true;
  }

  /** Frente e lados seguem o chão, para onde quer que a câmera olhe: mirar para baixo não a derruba. */
  private move(right: number, up: number, forward: number): void {
    const p = this.camera.position;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    let x = p.x + s * forward - c * right;
    let z = p.z + c * forward + s * right;
    const y = clamp(p.y + up, ...FLY_HEIGHT);
    const far = Math.hypot(x - this.car.x, z - this.car.z);
    if (far > FLY_RANGE) {
      x = this.car.x + ((x - this.car.x) * FLY_RANGE) / far;
      z = this.car.z + ((z - this.car.z) * FLY_RANGE) / far;
    }
    // Um eixo por vez: encostada na parede, a câmera desliza em vez de travar
    if (this.open(p.x, y, p.z)) p.y = y;
    if (this.open(x, p.y, p.z)) p.x = x;
    if (this.open(p.x, p.y, z)) p.z = z;
    this.dirty = true;
  }
  /** Só barra a entrada: quem já começa encostado, como no capô junto ao muro, pode sair. */
  private open(x: number, y: number, z: number): boolean {
    const p = this.camera.position;
    return !this.solids.some((b) => inside(b, x, y, z) && !inside(b, p.x, p.y, p.z));
  }
}
