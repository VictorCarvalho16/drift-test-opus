import { type CarSnapshot, type LessonDef, type TelemetryFrame } from '../../contracts';
import { FRAME, wrap, type DriftMeter } from '../drift';
import { nf } from '../text';
import { type Lesson, type LessonCheck } from './lesson';
import { Pilot, type Orbit } from './pilot';

/** Faixa pintada no pátio: `PATIO.circles[0]`. Um teste confere que são iguais. */
export const RING = { x: 55, z: 12, inner: 11, outer: 19 } as const;
const MEAN = [18, 40] as const;
const SPREAD = 9;
const INSIDE = 0.8;
const BINS = 36;
const GAP = 0.5;

const def: LessonDef = {
  number: 3,
  title: 'Círculo constante',
  goal: 'Segurar o ângulo e a linha ao mesmo tempo, dando a volta na faixa pintada.',
  steps: [
    {
      keys: 'Acelere até uns 45 km/h e chegue com o círculo à sua esquerda.',
      touch: 'Acelere até uns 45 km/h e chegue com o círculo à sua esquerda.',
    },
    {
      keys: 'Segure {left} e dê um toque no {handbrake} para a traseira soltar. Depois, {throttle}.',
      touch: 'Segure ◀ e dê um toque no Freio de mão para a traseira soltar. Depois, Acelerar.',
    },
    {
      keys: 'Abrindo demais? Mais ângulo: toque em {left}. Fechando demais? Toque em {right}.',
      touch: 'Abrindo demais? Mais ângulo: toque em ◀. Fechando demais? Toque em ▶.',
    },
  ],
  criterion:
    'Uma volta (360°) em drift ao redor do círculo, com ângulo médio de 18° a 40°, desvio de até 9° e 80% do tempo na faixa entre 11 e 19 m do centro.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: 40, z: -62, heading: 0 },
};

const START = 'Leve o carro até o círculo e comece o drift encostado na faixa.';

export class CircleCheck implements LessonCheck {
  progress = 0;
  feedback = START;
  done = false;
  /** Última volta em 36 fatias de 10°: quadros, soma do ângulo, soma dos quadrados e quadros na faixa. */
  private readonly count = new Float64Array(BINS);
  private readonly sum = new Float64Array(BINS);
  private readonly square = new Float64Array(BINS);
  private readonly inside = new Float64Array(BINS);
  private swept = 0;
  private bin = 0;
  private bearing = 0;
  private gap = 0;
  private side = 0;

  step({ car }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    const dx = car.position.x - RING.x;
    const dz = car.position.z - RING.z;
    const r = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, dz);
    const moved = wrap(bearing - this.bearing);
    this.bearing = bearing;
    this.gap = drift.drifting ? 0 : this.gap + FRAME;
    if (this.side !== 0) {
      if (drift.spun) return this.restart('O carro rodou. Volte para a faixa e tente de novo.');
      if (this.gap > GAP || (drift.drifting && drift.side !== this.side))
        return this.restart(
          `O drift acabou depois de ${nf((this.swept * 180) / Math.PI)}° da volta. Corrija com toques curtos e mantenha o acelerador.`,
        );
      if (r > RING.outer + 8)
        return this.restart('O carro abriu demais. Entre mais devagar ou com mais ângulo.');
      if (r < 4) return this.restart('O carro fechou demais e passou pelo meio do círculo.');
    } else if (drift.drifting && r < RING.outer + 4 && r > RING.inner - 4 && moved * drift.side > 0) {
      this.side = drift.side;
      this.feedback = 'Drift no círculo. Segure o ângulo até fechar a volta.';
    }
    if (this.side === 0) return;

    this.swept = Math.max(0, this.swept + moved * this.side);
    const bin = Math.floor((this.swept / (Math.PI * 2)) * BINS);
    while (this.bin < bin) {
      const n = ++this.bin % BINS;
      this.count[n] = this.sum[n] = this.square[n] = this.inside[n] = 0;
    }
    const i = this.bin % BINS;
    this.count[i]++;
    this.sum[i] += drift.abs;
    this.square[i] += drift.abs * drift.abs;
    if (r >= RING.inner && r <= RING.outer) this.inside[i]++;
    this.progress = Math.min(0.99, this.swept / (Math.PI * 2));
    if (this.swept >= Math.PI * 2) this.judge();
  }

  private judge(): void {
    let n = 0;
    let sum = 0;
    let square = 0;
    let inside = 0;
    for (let i = 0; i < BINS; i++) {
      n += this.count[i];
      sum += this.sum[i];
      square += this.square[i];
      inside += this.inside[i];
    }
    const mean = sum / n;
    const spread = Math.sqrt(Math.max(0, square / n - mean * mean));
    if (inside / n < INSIDE) this.say(0, inside / n);
    else if (mean < MEAN[0]) this.say(1, mean);
    else if (mean > MEAN[1]) this.say(2, mean);
    else if (spread > SPREAD) this.say(3, spread);
    else {
      this.done = true;
      this.progress = 1;
      this.feedback = `Volta completa: ângulo médio de ${nf(mean)}°, desvio de ${nf(spread, 1)}° e ${nf((inside / n) * 100)}% na faixa.`;
    }
  }
  /** Evita montar o mesmo texto a cada quadro: só refaz a cada 10° de círculo. */
  private said = -1;
  private say(what: number, value: number): void {
    if (this.said === this.bin) return;
    this.said = this.bin;
    this.feedback = [
      `Volta completa, mas só ${nf(value * 100)}% dela na faixa. Siga girando e fique entre as linhas.`,
      `Volta completa, mas com ângulo médio de ${nf(value)}°. Peça mais ângulo.`,
      `Volta completa, mas com ângulo médio de ${nf(value)}°. É ângulo demais: solte um pouco a direção.`,
      `O ângulo oscilou ${nf(value)}°. Use toques mais curtos para um lado e para o outro.`,
    ][what];
  }

  restart(feedback = START): void {
    if (this.done) return;
    this.side = this.swept = this.bin = this.progress = 0;
    this.count.fill(0);
    this.sum.fill(0);
    this.square.fill(0);
    this.inside.fill(0);
    this.said = -1;
    this.feedback = feedback;
  }
}

/** Valores achados por varredura na simulação, no meio de uma região ampla que funciona. */
const ORBIT: Orbit = { radius: 16, look: 0.8, angle: 36.5, least: 20, gain: 2, speed: 12.6, ease: 0.2 };
/** Um pouco mais de ângulo: com a linha acima, o drift da demonstração caía a 9° do fim da volta. */
const SHOW: Orbit = { ...ORBIT, angle: 38 };
/** Dá voltas no círculo até `check.done` ou o prazo. Também serve para medir ajustes. */
export class CircleDemo extends Pilot {
  constructor(
    private readonly check: { done: boolean },
    private readonly limit = 60,
    private readonly line = ORBIT,
  ) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > this.limit) return false;
    if (this.phase === 0) {
      this.pace(car, 14);
      this.aimAt(car, RING.x - this.line.radius, RING.z);
      if (car.position.z > RING.z - 6) this.go(1);
    } else if (this.phase === 1) {
      this.pull(1);
      if (this.angle > 21) this.go(2);
    } else {
      this.orbit(car, RING.x, RING.z, 1, this.line);
      // Perdeu o drift: puxa de novo assim que tiver velocidade
      if (this.angle < 8 && this.inPhase > 0.5 && car.speed > 11.5) this.go(1);
    }
    return true;
  }
}

export function circleLesson(): Lesson {
  const check = new CircleCheck();
  return { def, check, demo: new CircleDemo(check, 60, SHOW) };
}
