import { radToDeg, type CarSnapshot, type LessonDef, type TelemetryFrame } from '../../contracts';
import { FRAME, type DriftMeter } from '../drift';
import { nf } from '../text';
import { type Lesson, type LessonCheck } from './lesson';
import { Pilot } from './pilot';

const TURNS = 2;
const WANDER = 5;
/** Quanto tempo o drift pode falhar sem recomeçar a conta (s). */
const GAP = 0.5;

const def: LessonDef = {
  number: 2,
  title: 'Zerinho',
  goal: 'Soltar a traseira com o acelerador e continuar girando no mesmo lugar.',
  steps: [
    { keys: 'Parado, segure {left} ou {right}.', touch: 'Parado, segure ◀ ou ▶.' },
    {
      keys: 'Aperte {throttle} até a traseira escorregar.',
      touch: 'Segure Acelerar até a traseira escorregar.',
    },
    {
      keys: 'Continue segurando a direção. Se o ângulo crescer demais, solte o {throttle} por um instante.',
      touch: 'Continue segurando a seta. Se o ângulo crescer demais, solte Acelerar por um instante.',
    },
  ],
  criterion:
    'Duas voltas completas (720°) em drift, sem parar e sem rodar. O centro do giro anda menos de 5 m de uma volta para a outra.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: 5, z: -62, heading: 0 },
};

const START = 'Segure a direção para um lado e acelere até a traseira escorregar.';

export class DonutCheck implements LessonCheck {
  progress = 0;
  feedback = START;
  done = false;
  private side = 0;
  /** Quanto já girou na volta atual (rad) e voltas inteiras no mesmo lugar. */
  private turned = 0;
  private laps = 0;
  private sumX = 0;
  private sumZ = 0;
  private centerX = 0;
  private centerZ = 0;
  private gap = 0;
  private full = 0;

  step({ car, raw }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    this.full = car.input.throttle > 0.85 ? this.full + FRAME : 0;
    if (drift.spun) {
      this.restart(
        this.full > 0.5
          ? 'O carro rodou: o acelerador ficou no máximo com o carro já de lado. Solte por um instante quando ele começar a girar.'
          : 'O carro rodou. Endireite e comece de novo.',
      );
      return;
    }
    this.gap = drift.drifting ? 0 : this.gap + FRAME;
    if (!drift.drifting) {
      if (this.gap > GAP && this.side !== 0)
        this.restart(
          raw.throttle < 0.3
            ? 'O giro parou porque você ficou sem acelerar. Volte a acelerar antes de o carro endireitar.'
            : 'O giro parou: o carro endireitou. Continue segurando a direção para dentro.',
        );
      return;
    }
    if (drift.side !== this.side) {
      this.restart('A traseira soltou. Continue assim.');
      this.side = drift.side;
    }
    const step = drift.turned * this.side;
    this.turned += step;
    this.sumX += car.position.x * step;
    this.sumZ += car.position.z * step;
    if (this.turned >= Math.PI * 2) this.lap();
    if (!this.done)
      this.progress = Math.max(0, Math.min(0.99, (this.laps + this.turned / (Math.PI * 2)) / TURNS));
  }

  private lap(): void {
    const x = this.sumX / this.turned;
    const z = this.sumZ / this.turned;
    const moved = this.laps > 0 ? Math.hypot(x - this.centerX, z - this.centerZ) : 0;
    this.laps = moved < WANDER ? this.laps + 1 : 1;
    this.centerX = x;
    this.centerZ = z;
    this.turned = this.sumX = this.sumZ = 0;
    if (this.laps >= TURNS) {
      this.done = true;
      this.progress = 1;
      this.feedback = `Duas voltas em drift, e o centro andou só ${nf(moved, 1)} m.`;
    } else if (moved >= WANDER)
      this.feedback = `Você girou, mas o centro andou ${nf(moved)} m. Segure mais a direção para fechar o giro.`;
    else this.feedback = 'Uma volta completa. Falta mais uma no mesmo lugar.';
  }

  restart(feedback = START): void {
    if (this.done) return;
    this.side = this.turned = this.laps = this.sumX = this.sumZ = this.progress = 0;
    this.feedback = feedback;
  }
}

class DonutDemo extends Pilot {
  constructor(private readonly check: DonutCheck) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > 40) return false;
    this.keys.steer = 1;
    const soon = Math.abs(this.angle + this.rate * 0.25);
    this.keys.throttle = soon < 55 || radToDeg(Math.abs(car.yawRate)) < 20 ? 1 : 0;
    return true;
  }
}

export function donutLesson(): Lesson {
  const check = new DonutCheck();
  return { def, check, demo: new DonutDemo(check) };
}
