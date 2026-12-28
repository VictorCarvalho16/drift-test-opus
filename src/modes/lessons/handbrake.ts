import { msToKmh, type CarSnapshot, type LessonDef, type TelemetryFrame } from '../../contracts';
import { FRAME, type DriftMeter } from '../drift';
import { nf } from '../text';
import { Tries, type Lesson, type LessonCheck } from './lesson';
import { Pilot, type Path } from './pilot';

const SPEED = [40, 55] as const;
const PULL = [0.2, 0.8] as const;
const ANGLE = 20;
const AFTER = 2;
const NEED = 3;
/** Depois de soltar, prazo para o ângulo aparecer e falha máxima no drift (s). */
const WAIT = 1.5;
const GAP = 0.4;

const def: LessonDef = {
  number: 4,
  title: 'Freio de mão',
  goal: 'Começar o drift na hora que você quiser, sem depender da força do motor.',
  steps: [
    { keys: 'Chegue reto, entre 40 e 55 km/h.', touch: 'Chegue reto, entre 40 e 55 km/h.' },
    {
      keys: 'Segure {left} ou {right} e aperte {handbrake} por menos de meio segundo.',
      touch: 'Segure ◀ ou ▶ e aperte Freio de mão por menos de meio segundo.',
    },
    {
      keys: 'Solte o {handbrake}, aperte {throttle} e segure o drift por 2 s.',
      touch: 'Solte o Freio de mão, segure Acelerar e mantenha o drift por 2 s.',
    },
  ],
  criterion:
    'Três entradas certas nas últimas 5: chegar a 40-55 km/h, puxar por 0,2 a 0,8 s, passar de 20° e manter o drift por 2 s depois de soltar.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: 20, z: -75, heading: 0 },
};

const READY = 'Chegue reto entre 40 e 55 km/h, vire e puxe o freio de mão.';

export class HandbrakeCheck implements LessonCheck {
  progress = 0;
  feedback = READY;
  done = false;
  private readonly tries = new Tries();
  private phase: 'livre' | 'puxando' | 'solto' = 'livre';
  private pulled = 0;
  private since = 0;
  private entry = 0;
  private lost = 0;
  private peak = 0;
  private gap = 0;
  /** O drift pegou depois de soltar. */
  private caught = false;

  step({ car, raw }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    const on = raw.handbrake > 0.5;
    if (this.phase === 'livre') {
      // Parado ou já de lado, puxar o freio não é uma entrada
      if (!on || car.speed < 5 || drift.abs > 12) return;
      this.phase = 'puxando';
      this.entry = msToKmh(car.speed);
      this.pulled = this.peak = 0;
      this.caught = false;
    }
    if (drift.abs < 90) this.peak = Math.max(this.peak, drift.abs);
    if (drift.spun)
      return this.fail('O carro rodou. Solte o freio de mão antes, assim que a traseira escorregar.');
    if (this.phase === 'puxando') {
      if (on) {
        this.pulled += FRAME;
        if (this.pulled > 3) this.judgePull(car);
        return;
      }
      this.phase = 'solto';
      this.since = this.gap = 0;
      this.judgePull(car);
      return;
    }
    this.since += FRAME;
    this.gap = drift.drifting ? 0 : this.gap + FRAME;
    if (drift.drifting) this.caught = true;
    if ((this.peak < ANGLE || !this.caught) && this.since > WAIT)
      return this.fail(
        `A traseira só abriu ${nf(this.peak)}°. Vire primeiro e puxe com a direção ainda apertada.`,
      );
    if (this.caught && this.gap > GAP)
      return this.fail(
        raw.throttle < 0.3
          ? `O drift durou ${nf(this.since - this.gap, 1)} s: faltou acelerar logo depois de soltar o freio de mão.`
          : `O drift durou ${nf(this.since - this.gap, 1)} s. Continue segurando a direção para dentro e o acelerador.`,
      );
    if (this.since >= AFTER && this.peak >= ANGLE && drift.drifting) {
      this.finish(true, `Entrada certa: ${nf(this.entry)} km/h, ${nf(this.pulled, 1)} s de freio de mão.`);
    }
  }

  restart(): void {
    this.phase = 'livre';
  }

  private judgePull(car: CarSnapshot): void {
    this.lost = this.entry - msToKmh(car.speed);
    if (this.entry < SPEED[0]) this.fail(`Você puxou a ${nf(this.entry)} km/h. Chegue a pelo menos 40.`);
    else if (this.entry > SPEED[1])
      this.fail(`Você puxou a ${nf(this.entry)} km/h. Chegue mais devagar, até 55.`);
    else if (this.pulled < PULL[0])
      this.fail('O toque no freio de mão foi curto demais. Segure cerca de 0,4 s.');
    else if (this.pulled > PULL[1])
      this.fail(
        `Você segurou o freio de mão por ${nf(this.pulled, 1)} s e perdeu ${nf(this.lost)} km/h. Solte assim que a traseira escorregar.`,
      );
  }
  private fail(why: string): void {
    this.finish(false, why);
  }
  private finish(ok: boolean, said: string): void {
    this.phase = 'livre';
    this.tries.add(ok);
    const { hits } = this.tries;
    this.done = hits >= NEED;
    this.progress = this.done ? 1 : hits / NEED;
    this.feedback = this.done
      ? `${said} Três entradas certas: o freio de mão é seu.`
      : ok
        ? `${said} Faltam ${NEED - hits}. Endireite e faça de novo.`
        : said;
  }
}

/** Trajetórias medidas na simulação, do ponto da entrada até o carro endireitar. */
const PATH: Path = [
  [0, 0],
  [8, 0],
  [14, 5],
  [18, 12],
  [17, 20],
  [13, 27],
  [5, 32],
];

class HandbrakeDemo extends Pilot {
  private side = 0;
  constructor(private readonly check: HandbrakeCheck) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > 90) return false;
    if (this.phase === 0) {
      this.side = this.prepare(car, 13.5, PATH);
      if (this.side !== 0) this.go(1);
      return true;
    }
    const angle = this.angle * this.side;
    if (this.phase === 1) {
      this.pull(this.side);
      if (angle > 21) this.go(2);
      else if (this.inPhase > 2.5) this.go(0);
    } else {
      this.hold(this.side, 34);
      if (this.inPhase > 2 || angle < 8) this.go(0);
    }
    return true;
  }
}

export function handbrakeLesson(): Lesson {
  const check = new HandbrakeCheck();
  return { def, check, demo: new HandbrakeDemo(check) };
}
