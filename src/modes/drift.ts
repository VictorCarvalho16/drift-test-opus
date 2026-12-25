import { radToDeg, TELEMETRY_RATE, type CarSnapshot } from '../contracts';

export const FRAME = 1 / TELEMETRY_RATE;
/** Definição de "em drift" (docs/discovery/setup-and-teaching.md, seção 5). */
export const DRIFT = { angle: 15, speed: 10 / 3.6, confirm: 0.3, forgive: 0.25 } as const;
/** Acima deste ângulo o carro rodou (graus). */
export const SPIN_ANGLE = 100;

/** Mede o drift quadro a quadro. Usado pelas lições, pelos pontos e pela comparação. */
export class DriftMeter {
  /** Ângulo com sinal (graus): positivo = curva à esquerda. */
  angle = 0;
  abs = 0;
  /** +1 esquerda, -1 direita: lado do drift atual, ou do último. */
  side: 1 | -1 = 1;
  drifting = false;
  /** Há quanto tempo o drift atual dura (s). */
  held = 0;
  /** Quanto a trajetória virou neste quadro (rad, positivo para a esquerda). */
  turned = 0;
  /** Verdadeiro só no quadro em que o carro passa de SPIN_ANGLE. */
  spun = false;
  private good = 0;
  private bad = 0;
  private course = 0;
  private moving = false;
  private spinning = false;

  reset(): void {
    this.angle = this.abs = this.held = this.turned = this.good = this.bad = 0;
    this.drifting = this.spun = this.moving = this.spinning = false;
  }

  step(car: CarSnapshot): void {
    const a = radToDeg(car.driftAngle);
    this.angle = a;
    this.abs = Math.abs(a);
    this.turned = 0;
    if (car.speed > 1) {
      const course = Math.atan2(car.velocity.x, car.velocity.z);
      if (this.moving) this.turned = wrap(course - this.course);
      this.course = course;
      this.moving = true;
    } else this.moving = false;

    this.spun = !this.spinning && this.abs > SPIN_ANGLE && car.speed > 2;
    if (this.spun) this.spinning = true;
    else if (this.abs < 45) this.spinning = false;

    const rear = (car.wheels[2].peakUse + car.wheels[3].peakUse) / 2;
    const side = a >= 0 ? 1 : -1;
    const ok = this.abs >= DRIFT.angle && this.abs < 90 && car.speed >= DRIFT.speed && rear > 1;
    if (this.drifting) {
      this.held += FRAME;
      this.bad = ok && side === this.side ? 0 : this.bad + FRAME;
      // Trocar de lado ou rodar encerra na hora; uma falha curta é perdoada
      if (this.spun || this.bad > DRIFT.forgive || (ok && side !== this.side)) {
        this.drifting = false;
        this.held = this.good = this.bad = 0;
      }
    }
    if (!this.drifting) {
      this.good = !ok ? 0 : side === this.side ? this.good + FRAME : FRAME;
      if (ok) this.side = side;
      if (this.good >= DRIFT.confirm) {
        this.drifting = true;
        this.held = this.good;
      }
    }
  }
}

/** Traz um ângulo para o intervalo de -π a π. */
export function wrap(a: number): number {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
}
