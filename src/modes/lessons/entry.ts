import type { TelemetryFrame } from '../../contracts';
import { DRIFT, FRAME, type DriftMeter } from '../drift';

export type Technique = 'power-over' | 'feint' | 'tranco' | 'freio-de-mao';

/** Limites da seção 5 do documento de didática, ajustados ao carro do jogo. */
export const ENTRY = {
  angle: 20,
  /** Prazo entre acelerar e passar de 20° no power over (s). */
  power: 2,
  /** Fim da virada para fora até 20° para dentro (s). */
  feint: 1.5,
  /** Giro mínimo para fora (rad/s): 8°/s. */
  outward: (8 * Math.PI) / 180,
  /** Por quanto tempo é preciso virar para fora, para uma correção pequena não contar (s). */
  swing: 0.2,
  /** Duração máxima do toque na embreagem (ou no freio de mão com acelerador) e prazo depois dele (s). */
  tap: 0.5,
  kick: 1,
  /** Pico de torque nas rodas em relação ao que havia antes do tranco. */
  gain: 1.3,
  throttle: 0.7,
} as const;

/**
 * Reconhece como um drift começou. No quadro em que o ângulo passa de 20° vindo de carro reto,
 * `started` fica verdadeiro e os outros campos descrevem a entrada.
 */
export class EntryWatch {
  started = false;
  technique: Technique | null = null;
  /** Da causa até 20° (s). */
  took = 0;
  /** Torque do tranco dividido pelo torque de antes. */
  gain = 0;
  /** O tranco veio de um toque no freio de mão, sem embreagem. */
  byHand = false;
  side: 1 | -1 = 1;
  /** Tempo desde a última virada para fora da curva (s). */
  outward = 99;

  private calm = 0;
  private armed = false;
  private waiting = false;
  private sinceThrottle = 99;
  private left = 0;
  private right = 0;
  private sinceLeft = 99;
  private sinceRight = 99;
  private sinceKick = 99;
  private sinceHand = 99;
  private pressing = 0;
  private kept = true;
  private sinceRelease = 99;
  private tooLong = false;
  private torque = 0;
  private torqueBefore = 0;
  private peak = 0;

  /** Orientação independente da classificação. Um toque ruim pode nem gerar drift. */
  get kickPhase(): 'ready' | 'release' | 'long' | 'gas' | 'wait' | 'miss' {
    if (!this.pressing && this.sinceRelease > 2) return 'ready';
    if (!this.kept) return 'gas';
    if (this.tooLong) return 'long';
    if (this.pressing) return 'release';
    return this.sinceRelease <= ENTRY.kick ? 'wait' : 'miss';
  }

  step({ car, raw }: TelemetryFrame, drift: DriftMeter): void {
    // Depois de uma entrada já avaliada, não substituir o resultado por dicas de aproximação.
    if (this.started && !this.pressing) this.sinceRelease = 99;
    this.started = false;
    this.sinceThrottle = raw.throttle < ENTRY.throttle ? 0 : this.sinceThrottle + FRAME;
    // O jogador precisa ter virado para fora: a inércia sozinha não conta
    this.left = car.yawRate > ENTRY.outward && raw.steer > 0.3 ? this.left + FRAME : 0;
    this.right = car.yawRate < -ENTRY.outward && raw.steer < -0.3 ? this.right + FRAME : 0;
    this.sinceLeft = this.left > ENTRY.swing ? 0 : this.sinceLeft + FRAME;
    this.sinceRight = this.right > ENTRY.swing ? 0 : this.sinceRight + FRAME;

    const spin = Math.max(5, Math.abs(car.wheels[2].omega + car.wheels[3].omega) / 2);
    const torque = car.wheelPower / spin;
    const pressed = raw.clutch > 0.5 || raw.handbrake > 0.5;
    this.sinceRelease += FRAME;
    if (pressed) {
      if (this.pressing === 0) {
        this.torqueBefore = Math.max(200, this.torque);
        this.kept = true;
        this.byHand = raw.handbrake > 0.5 && raw.clutch <= 0.5;
      }
      if (raw.throttle < 0.6) this.kept = false;
      this.pressing += FRAME;
      this.tooLong = this.pressing > ENTRY.tap;
    } else if (this.pressing > 0) {
      this.sinceRelease = 0;
      if (this.kept && !this.tooLong) {
        this.sinceKick = 0;
        this.peak = 0;
      } else if (this.byHand) this.sinceHand = 0;
      this.pressing = 0;
    }
    if (this.sinceKick < 0.4) this.peak = Math.max(this.peak, torque);
    this.torque += (torque - this.torque) * Math.min(1, FRAME / 0.15);

    if (this.armed && drift.abs >= ENTRY.angle && drift.abs < 90 && car.speed > 3) {
      this.armed = false;
      this.waiting = true;
    }
    // Durante o toque, ou logo depois dele, ainda falta medir o tranco
    if (this.waiting && !(pressed && this.kept && this.pressing <= ENTRY.tap) && this.sinceKick >= 0.15) {
      this.waiting = false;
      this.started = drift.abs >= DRIFT.angle;
      if (this.started) this.classify(drift.angle > 0 ? 1 : -1, pressed);
    }
    this.calm = drift.abs < 10 && car.speed > 3 ? this.calm + FRAME : 0;
    if (this.calm > 0.4) this.armed = true;
    this.sinceKick += FRAME;
    this.sinceHand += FRAME;
  }

  private classify(side: 1 | -1, pressed: boolean): void {
    this.side = side;
    this.gain = this.sinceKick < 2 ? this.peak / this.torqueBefore : 0;
    this.outward = side > 0 ? this.sinceRight : this.sinceLeft;
    if (this.sinceHand < 1.5 || (pressed && this.byHand && !this.kept))
      this.set('freio-de-mao', this.sinceHand);
    else if (this.sinceKick < 2 && this.gain >= ENTRY.gain) this.set('tranco', this.sinceKick);
    else if (this.outward <= ENTRY.feint) this.set('feint', this.outward);
    else if (this.sinceThrottle < 4) this.set('power-over', this.sinceThrottle);
    else this.set(null, 0);
  }
  private set(technique: Technique | null, took: number): void {
    this.technique = technique;
    this.took = took;
  }
}
