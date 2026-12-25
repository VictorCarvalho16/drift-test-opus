import type RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { BodyContact } from '../contracts';
import { GROUP_PROP, type Car } from './car';
import { DT } from './spec';

/** Mudança de velocidade em um passo que nem pneu nem gravidade conseguem dar (m/s). */
const JOLT = 0.15;
/** Passos somados a partir do primeiro toque: o choque se espalha por alguns deles. */
const WINDOW = 4;
const MIN_HIT = 0.4;
/** Tempo sem choque para a próxima batida contar como nova (s). */
const QUIET = 0.12;

/** Lê as batidas da carroceria depois de cada passo. Nada aqui altera a simulação. */
export class ContactReader {
  readonly state: BodyContact = { hits: 0, hitSpeed: 0, hitCone: false, scrape: 0 };
  private readonly before = { x: 0, y: 0, z: 0 };
  private readonly now = { x: 0, y: 0, z: 0 };
  /** O Rapier prevê o toque: o choque pode vir um passo antes de as peças encostarem. */
  private near = false;
  private touching = false;
  private cone = false;
  private wasCone = false;
  private sum = 0;
  private left = 0;
  private quiet = QUIET;
  private world!: RAPIER.World;
  private car!: Car;
  private other!: RAPIER.Collider;

  attach(world: RAPIER.World, car: Car): void {
    this.world = world;
    this.car = car;
    this.sum = this.left = this.state.scrape = 0;
    this.quiet = QUIET;
    this.wasCone = false;
    car.body.linvel(this.now);
  }

  read(): void {
    this.before.x = this.now.x;
    this.before.y = this.now.y;
    this.before.z = this.now.z;
    this.car.body.linvel(this.now);
    this.near = this.touching = this.cone = false;
    this.world.contactPairsWith(this.car.shell, this.pair);

    const dx = this.now.x - this.before.x;
    const dy = this.now.y - this.before.y;
    const dz = this.now.z - this.before.z;
    const jolt = this.near ? Math.hypot(dx, dy, dz) : 0;
    const speed = Math.hypot(this.now.x, this.now.z);
    this.quiet += DT;
    if (jolt > JOLT) {
      if (this.left === 0 && this.quiet >= QUIET) {
        this.left = WINDOW;
        this.sum = 0;
      }
      this.quiet = 0;
    }
    if (this.left > 0) {
      this.sum += jolt;
      if (--this.left === 0 && this.sum > MIN_HIT) this.hit(this.sum, false);
    }
    if (this.cone && !this.wasCone && speed > 1) this.hit(speed, true);
    this.wasCone = this.cone;
    this.state.scrape = this.touching ? speed : 0;
  }

  private hit(speed: number, cone: boolean): void {
    this.state.hits++;
    this.state.hitSpeed = speed;
    this.state.hitCone = cone;
  }

  private readonly pair = (other: RAPIER.Collider): void => {
    this.other = other;
    this.world.contactPair(this.car.shell, other, this.manifold);
  };

  private readonly manifold = (m: RAPIER.TempContactManifold): void => {
    if (m.numContacts() === 0) return;
    const cone = this.other.collisionGroups() === GROUP_PROP;
    if (!cone) this.near = true;
    for (let i = 0; i < m.numContacts(); i++)
      if (m.contactDist(i) < 0.02) {
        if (cone) this.cone = true;
        else this.touching = true;
        return;
      }
  };
}
