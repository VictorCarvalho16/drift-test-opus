import type RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  CONE,
  GRAVITY,
  PROP_STRIDE,
  type CarSnapshot,
  type DriverInput,
  type Pose,
  type SetupParams,
  type TrackDef,
  type Weather,
} from '../contracts';
import { Car, GROUP_PROP, GROUP_WORLD } from './car';
import { ContactReader } from './body-contact';
import { DT } from './spec';

/** Mundo físico completo: chão, obstáculos, cones e o carro. Mesma entrada, mesmo resultado. */
export class Simulation {
  /** Pose dos cones após o último passo, PROP_STRIDE números por cone. */
  readonly props: Float32Array;
  private world!: RAPIER.World;
  private car!: Car;
  private cones: RAPIER.RigidBody[] = [];
  private readonly contact = new ContactReader();
  private tp = { x: 0, y: 0, z: 0 };
  private tq = { x: 0, y: 0, z: 0, w: 1 };

  constructor(
    private readonly rapier: typeof RAPIER,
    private readonly track: TrackDef,
    setup: SetupParams,
    pose: Pose = track.spawn,
    speed = 0,
    gear = 1,
    weather: Weather = 'seco',
  ) {
    this.props = new Float32Array(track.cones.length * PROP_STRIDE);
    this.reset(setup, pose, speed, gear, weather);
  }

  /** Recria o mundo do zero, para que nada do estado anterior influencie o próximo teste. */
  reset(
    setup: SetupParams,
    pose: Pose = this.track.spawn,
    speed = 0,
    gear = 1,
    weather: Weather = 'seco',
  ): void {
    const R = this.rapier;
    if (this.world) this.world.free();
    const world = new R.World({ x: 0, y: -GRAVITY, z: 0 });
    world.timestep = DT;
    this.world = world;
    world.createCollider(
      R.ColliderDesc.cuboid(600, 5, 600)
        .setTranslation(0, -5, 0)
        .setFriction(0.6)
        .setCollisionGroups(GROUP_WORLD),
    );
    for (const b of this.track.solids) {
      world.createCollider(
        R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
          .setTranslation(b.x, b.h / 2, b.z)
          .setRotation({ x: 0, y: Math.sin(b.heading / 2), z: 0, w: Math.cos(b.heading / 2) })
          .setFriction(0.2)
          .setCollisionGroups(GROUP_WORLD),
      );
    }
    this.cones = this.track.cones.map((c) => {
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(c.x, CONE.height / 2, c.z)
          .setLinearDamping(0.4)
          .setAngularDamping(0.8)
          .setSleeping(true),
      );
      world.createCollider(
        R.ColliderDesc.cone(CONE.height / 2, CONE.radius)
          .setMass(CONE.mass)
          .setFriction(0.7)
          .setRestitution(0.2)
          .setCollisionGroups(GROUP_PROP),
        body,
      );
      return body;
    });
    this.car = new Car(R, world, setup, pose, weather);
    if (speed !== 0 || gear !== 1) this.car.place(pose, speed, gear);
    world.step(); // monta a estrutura de busca dos raios
    this.car.place(pose, speed, gear);
    this.contact.attach(world, this.car);
    this.readProps();
  }

  step(input: DriverInput): void {
    this.car.step(input);
    this.world.step();
    this.contact.read();
    this.readProps();
  }

  read(out: CarSnapshot): void {
    this.car.read(out);
    Object.assign(out.body, this.contact.state);
  }

  private readProps(): void {
    for (let i = 0; i < this.cones.length; i++) {
      const b = this.cones[i];
      if (b.isSleeping() && this.props[i * PROP_STRIDE + 6] !== 0) continue;
      const p = b.translation(this.tp);
      const q = b.rotation(this.tq);
      const o = i * PROP_STRIDE;
      this.props[o] = p.x;
      this.props[o + 1] = p.y;
      this.props[o + 2] = p.z;
      this.props[o + 3] = q.x;
      this.props[o + 4] = q.y;
      this.props[o + 5] = q.z;
      this.props[o + 6] = q.w;
    }
  }

  /** Resumo do estado, para testar determinismo (FNV-1a sobre o snapshot do Rapier). */
  hash(): string {
    let h = 0x811c9dc5;
    for (const b of this.world.takeSnapshot()) h = Math.imul(h ^ b, 0x01000193);
    return (h >>> 0).toString(16);
  }

  dispose(): void {
    this.world.free();
  }
}
