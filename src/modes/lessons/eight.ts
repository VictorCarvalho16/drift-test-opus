import { type CarSnapshot, type LessonDef, type TelemetryFrame } from '../../contracts';
import { DRIFT, FRAME, wrap, type DriftMeter } from '../drift';
import { nf } from '../text';
import { type Lesson, type LessonCheck } from './lesson';
import { Pilot, type Orbit } from './pilot';

/** Os dois cones do oito no pátio. Um teste confere que são os mesmos do mundo. */
export const EIGHT = [
  { x: -55, z: -3 },
  { x: -55, z: 27 },
] as const;
const SWAPS = 4;
const SIDE = 15;
const SWAP_TIME = 1.8;
const STRAIGHT = 0.8;
/** Abaixo deste ângulo o carro está reto; sem drift por mais de `LOST` segundos, a sequência recomeça. */
const FLAT = 10;
const LOST = 2.5;
/** Quanto é preciso contornar cada cone entre uma troca e outra (graus). */
const AROUND = 120;

const def: LessonDef = {
  number: 5,
  title: 'Oito',
  goal: 'Trocar o lado do drift usando o peso do carro, contornando um cone de cada vez.',
  steps: [
    {
      keys: 'Comece o drift em volta do primeiro cone, com o cone do lado de dentro.',
      touch: 'Comece o drift em volta do primeiro cone, com o cone do lado de dentro.',
    },
    {
      keys: 'Quando o outro cone aparecer à frente, segure a tecla contrária (A ou D).',
      touch: 'Quando o outro cone aparecer à frente, segure a seta contrária (◀ ou ▶).',
    },
    {
      keys: 'O peso passa, o carro cruza reto e escorrega para o outro lado. Mantenha o W.',
      touch: 'O peso passa, o carro cruza reto e escorrega para o outro lado. Mantenha Acelerar.',
    },
  ],
  criterion:
    'Dois oitos seguidos (4 trocas): 15° ou mais de cada lado, até 1,8 s por troca, no máximo 0,8 s com o carro reto e um cone contornado de cada vez.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: -41.4, z: -72, heading: 0 },
};

const START = 'Comece o drift em volta do primeiro cone.';

export class EightCheck implements LessonCheck {
  progress = 0;
  feedback = START;
  done = false;
  private side = 0;
  /** Tempo desde a última vez com 15° ou mais deste lado, e parte dele com o carro reto (s). */
  private away = 0;
  private flat = 0;
  private swaps = 0;
  /** Quanto contornou cada cone neste lado (rad), e qual contornou antes. */
  private readonly around = [0, 0];
  private readonly bearing = [0, 0];
  private before = -1;

  step({ car }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    for (let i = 0; i < 2; i++) {
      const b = Math.atan2(car.position.x - EIGHT[i].x, car.position.z - EIGHT[i].z);
      this.around[i] += wrap(b - this.bearing[i]) * this.side;
      this.bearing[i] = b;
    }
    if (this.side === 0) {
      if (drift.drifting) this.begin(drift.side, 'Drift. Contorne o cone e troque de lado.');
      return;
    }
    if (drift.spun)
      return this.restart('O carro rodou na troca. Espere ele ficar reto antes de acelerar tudo.');
    if (drift.angle * this.side >= SIDE) this.away = this.flat = 0;
    else {
      this.away += FRAME;
      if (drift.abs < FLAT) this.flat += FRAME;
    }
    if (drift.angle * this.side <= -SIDE && drift.drifting) this.swap(drift.side);
    else if (this.away > LOST)
      this.restart(
        `O carro ficou reto por ${nf(this.flat, 1)} s e a sequência acabou. Segure a direção contrária e continue acelerando.`,
      );
  }

  /** O drift do lado novo já dura DRIFT.confirm quando é reconhecido: esse tempo não é da troca. */
  private swap(side: number): void {
    const took = this.away - DRIFT.confirm;
    const cone = this.around[0] > this.around[1] ? 0 : 1;
    const deg = (this.around[cone] * 180) / Math.PI;
    if (deg < AROUND || cone === this.before) {
      this.before = -1;
      this.count(0);
      this.begin(side, 'Troca sem contornar o cone. Dê a volta em um cone antes de ir para o outro.');
      return;
    }
    this.before = cone;
    if (took > SWAP_TIME || this.flat > STRAIGHT) {
      this.count(0);
      this.begin(
        side,
        took > SWAP_TIME
          ? `A troca levou ${nf(took, 1)} s. Segure a direção contrária sem soltar o acelerador.`
          : `O carro ficou reto por ${nf(this.flat, 1)} s na troca. Acelere assim que ele passar do meio.`,
      );
      return;
    }
    this.count(this.swaps + 1);
    if (this.done) this.feedback = `Quatro trocas seguidas. A última levou ${nf(took, 1)} s.`;
    else this.begin(side, `Troca de ${nf(took, 1)} s. ${this.swaps} de ${SWAPS}: vá para o outro cone.`);
  }
  private count(n: number): void {
    this.swaps = n;
    this.done = n >= SWAPS;
    this.progress = n / SWAPS;
  }
  private begin(side: number, feedback: string): void {
    this.side = side;
    this.away = this.flat = this.around[0] = this.around[1] = 0;
    this.feedback = feedback;
  }
  restart(feedback = START): void {
    if (this.done) return;
    this.side = 0;
    this.before = -1;
    this.count(0);
    this.feedback = feedback;
  }
}

/** Valores achados por varredura na simulação. O raio pedido é menor que o que o carro faz (14 a 18 m). */
const ORBIT: Orbit = { radius: 11.8, look: 0.1, angle: 35.3, least: 29, gain: 1.9, speed: 14, ease: 0.05 };
/** Troca quando o outro cone fica a este ângulo para dentro da próxima curva (graus). */
const TURN_IN = 6.6;
class EightDemo extends Pilot {
  private cone = 0;
  private side = -1;
  constructor(private readonly check: EightCheck) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > 90) return false;
    const here = EIGHT[this.cone];
    if (this.phase === 0) {
      this.pace(car, 14);
      this.aimAt(car, here.x + 13.6, here.z);
      if (car.position.z > here.z - 15) this.go(1);
    } else if (this.phase === 1) {
      this.pull(this.side);
      if (this.angle * this.side > 19) this.go(2);
    } else if (this.phase === 2) {
      this.orbit(car, here.x, here.z, this.side, ORBIT);
      const next = EIGHT[1 - this.cone];
      const dx = next.x - car.position.x;
      const dz = next.z - car.position.z;
      const course = Math.atan2(car.velocity.x, car.velocity.z);
      const off = (wrap(Math.atan2(dx, dz) - course) * 180) / Math.PI;
      // O outro cone tem de ficar do lado de dentro do próximo drift
      const inside = -off * this.side;
      if (this.inPhase > 1 && inside > TURN_IN && inside < 60) {
        this.cone = 1 - this.cone;
        this.side = -this.side;
        this.go(3);
      } else if (this.angle * this.side < 8 && this.inPhase > 0.5 && car.speed > 11.5) this.go(1);
    } else {
      this.keys.steer = this.side;
      this.keys.throttle = 1;
      if (this.angle * this.side > 34) this.go(2);
      else if (this.inPhase > 2.5) this.go(1);
    }
    return true;
  }
}

export function eightLesson(): Lesson {
  const check = new EightCheck();
  return { def, check, demo: new EightDemo(check) };
}
