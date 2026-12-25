import {
  createSnapshot,
  neutralControls,
  createAssistReport,
  type TelemetryFrame,
  type TrackDef,
} from '../../src/contracts';
import { RouteLine } from '../../src/modes';

/** Circuito sintético: círculo ondulado de 12 m de largura, corrido para a esquerda. Só para testar as regras. */
export const LOOP: TrackDef = {
  id: 'volta-de-teste',
  name: 'Volta de teste',
  spawn: { x: 0, z: 0, heading: 0 },
  solids: [],
  cones: [],
  circles: [],
  route: Array.from({ length: 180 }, (_, i) => {
    const t = (i / 180) * Math.PI * 2;
    const r = 90 + 12 * Math.cos(3 * t);
    return { x: r * Math.cos(-t), z: r * Math.sin(t), width: 12 };
  }),
  corners: [
    { name: 'Curva 1', from: 40, to: 70, side: 'direita' },
    { name: 'Curva 2', from: 180, to: 210, side: 'esquerda' },
    { name: 'Curva 3', from: 230, to: 260, side: 'direita' },
    { name: 'Curva 4', from: 280, to: 310, side: 'esquerda' },
    { name: 'Curva 5', from: 450, to: 480, side: 'esquerda' },
  ],
};

export interface GhostPlan {
  /** Velocidade ao longo do eixo (m/s); negativa anda para trás na pista. */
  speed: number;
  /** Ângulo de drift (graus) e distância à esquerda do eixo (m) em cada posição. */
  angle?: (s: number) => number;
  offset?: (s: number) => number;
}

/** Carro sem física que anda pelo eixo: prova as regras com números conhecidos. */
export class Ghost {
  readonly frame: TelemetryFrame = {
    car: createSnapshot(),
    raw: neutralControls(),
    assist: createAssistReport(),
  };
  s: number;
  constructor(
    readonly route: RouteLine,
    start = 0,
  ) {
    this.s = start;
    this.place({ speed: 0 });
  }
  step(plan: GhostPlan): TelemetryFrame {
    this.s += plan.speed / 60;
    this.frame.car.time += 1 / 60;
    this.place(plan);
    return this.frame;
  }
  private place({ speed, angle, offset }: GhostPlan): void {
    const { car } = this.frame;
    const p = this.route.pose(this.s);
    const o = offset?.(this.s) ?? 0;
    const course = p.heading + (speed < 0 ? Math.PI : 0);
    car.position.x = p.x + Math.cos(p.heading) * o;
    car.position.z = p.z - Math.sin(p.heading) * o;
    car.speed = car.forwardSpeed = Math.abs(speed);
    car.velocity.x = Math.sin(course) * car.speed;
    car.velocity.z = Math.cos(course) * car.speed;
    car.driftAngle = ((angle?.(this.s) ?? 0) * Math.PI) / 180;
    car.heading = course + car.driftAngle;
    for (const w of car.wheels) {
      w.contact = true;
      // De lado, o pneu passa do pico
      w.peakUse = Math.abs(car.driftAngle) > 0.17 ? 2 : 0.3;
      w.point.x = car.position.x;
      w.point.z = car.position.z;
    }
  }
}
