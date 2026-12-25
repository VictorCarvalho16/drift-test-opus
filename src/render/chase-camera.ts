import * as T from 'three/webgpu';
import { clamp, degToRad, radToDeg, type CarSnapshot } from '../contracts';

export type CameraMode = 'perseguicao' | 'capo' | 'aerea';
const MODES: CameraMode[] = ['perseguicao', 'capo', 'aerea'];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Com a tela em pé, abre o ângulo vertical até caber ao menos este ângulo na horizontal. */
const MIN_WIDE = 44;
const fitFov = (fov: number, aspect: number): number =>
  Math.min(100, Math.max(fov, 2 * radToDeg(Math.atan(Math.tan(degToRad(MIN_WIDE / 2)) / aspect))));
const ease = (halfLife: number, dt: number): number => 1 - Math.pow(0.5, dt / halfLife);

/** Fica entre a direção do carro e a do movimento, para o ângulo de drift ser legível. Sem tremor. */
export class ChaseCamera {
  mode: CameraMode = 'perseguicao';
  calm = false;
  private yaw = 0;
  private offset = 0;
  private look = 0;
  private fov = 58;
  private readonly target = new T.Vector3();
  private readonly v = new T.Vector3();

  constructor(readonly camera: T.PerspectiveCamera) {}

  next(): CameraMode {
    this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
    return this.mode;
  }
  snap(heading: number): void {
    this.yaw = heading;
    this.offset = this.look = 0;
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
    if (this.mode === 'aerea') {
      cam.position.set(p.x, 34, p.z - 0.01);
      cam.up.set(0, 0, 1);
      cam.lookAt(p.x, 0, p.z);
    } else if (this.mode === 'capo') {
      cam.up.set(0, 1, 0);
      cam.position.copy(this.v.set(0, 0.62, 0.55).applyQuaternion(car.quaternion)).add(p);
      const a = heading + this.offset * 0.65 + this.look + (back ? Math.PI : 0);
      this.target.set(
        cam.position.x + Math.sin(a) * 10,
        cam.position.y - 0.6,
        cam.position.z + Math.cos(a) * 10,
      );
      cam.lookAt(this.target);
    } else {
      cam.up.set(0, 1, 0);
      const a = this.yaw + this.offset + this.look + (back ? Math.PI : 0);
      cam.position.set(p.x - Math.sin(a) * 5.4, p.y + 1.35, p.z - Math.cos(a) * 5.4);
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
