import { type CarSnapshot, type LessonDef, type TelemetryFrame } from '../../contracts';
import { FRAME, type DriftMeter } from '../drift';
import { nf } from '../text';
import { Tries, type Lesson, type LessonCheck } from './lesson';
import { Pilot, type Path } from './pilot';

/** Parte 1: do turbo vazio ao cheio, em linha reta, com o acelerador no fundo. */
const EMPTY = 0.1;
const FULL = 0.85;
const PEDAL = 0.7;
const HALF = 0.6;
const FILLS = 2;
/** Parte 2: pressão ao passar de `ANGLE`, e a menor pressão aceita nos `HOLD` segundos seguintes. */
const ANGLE = 20;
const READY = 0.6;
const LOW = 0.35;
const HOLD = 3;
const NEED = 3;
const GAP = 0.4;

const def: LessonDef = {
  number: 9,
  title: 'Turbo: acelerar antes',
  goal: 'Sentir a força chegar atrasada e pisar antes de precisar dela.',
  steps: [
    {
      keys: 'Reto, a uns 50 km/h: solte o {throttle} por 1 s, depois aperte até o fim e veja a barra Turbo encher.',
      touch: 'Reto, a uns 50 km/h: solte Acelerar por 1 s, depois segure e veja a barra Turbo encher.',
    },
    {
      keys: 'Para o drift: aperte {throttle} ainda reto. Com a barra acima da metade, vire com {left} ou {right}.',
      touch: 'Para o drift: segure Acelerar ainda reto. Com a barra acima da metade, vire com ◀ ou ▶.',
    },
    {
      keys: 'No drift, não solte o {throttle} por muito tempo: o turbo esvazia, e a força demora a voltar.',
      touch: 'No drift, não solte Acelerar por muito tempo: o turbo esvazia, e a força demora a voltar.',
    },
  ],
  criterion:
    'Encher o turbo 2 vezes em linha reta. Depois, 3 drifts certos nas últimas 5 tentativas: passar de 20° com o turbo em 60% ou mais e segurar por 3 s sem deixar cair abaixo de 35%.',
  simplified:
    'O carro da lição tem um turbo grande, com tempos estimados. No carro de fábrica, a força chega na hora.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: -70, z: -64, heading: 0 },
  setup: { turbo: 2, powerCv: 340 },
};

const START = 'Reto, a uns 50 km/h: solte o acelerador até o turbo esvaziar e depois pise até o fim.';
const DRIFT_NOW = 'Agora, drift: pise ainda reto e só vire com o turbo acima de 60%.';
const pct = (x: number): string => `${nf(x * 100)}%`;

export class TurboCheck implements LessonCheck {
  progress = 0;
  feedback = START;
  done = false;
  private fills = 0;
  /** Tempo de pé embaixo desde o turbo vazio (s); negativo enquanto ele ainda não esvaziou. */
  private filling = -1;
  private readonly tries = new Tries();
  private calm = 0;
  private armed = false;
  private holding = false;
  private held = 0;
  private gap = 0;
  private entry = 0;
  private lowest = 1;

  /** Drifts certos para concluir. A demonstração pede menos. */
  constructor(private readonly need = NEED) {}

  /** Já encheu as vezes pedidas: a vez agora é do drift. */
  get sliding(): boolean {
    return this.fills >= FILLS;
  }

  /** O próximo enchimento já emenda com o drift. */
  get last(): boolean {
    return this.fills >= FILLS - 1;
  }

  step({ car }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    if (this.sliding) this.slide(car, drift);
    else this.fill(car, drift);
  }

  restart(): void {
    this.filling = -1;
    this.calm = 0;
    this.armed = this.holding = false;
  }

  private fill(car: CarSnapshot, drift: DriftMeter): void {
    if (drift.abs > 10 || car.speed < 5) this.filling = -1;
    else if (car.boost < EMPTY && car.input.throttle < 0.1) this.filling = 0;
    else if (this.filling < 0) return;
    else if (car.input.throttle < PEDAL && this.filling > 0.3) {
      this.filling = -1;
      // Toques para manter a velocidade não são uma tentativa
      if (car.boost < HALF) return;
      this.feedback = `O turbo parou em ${pct(car.boost)}: você aliviou antes de encher. Solte tudo e pise até o fim.`;
    } else {
      this.filling += FRAME;
      if (car.boost < FULL) return;
      this.fills++;
      const took = `O turbo levou ${nf(this.filling, 1)} s para encher. Só aí veio a força toda.`;
      this.filling = -1;
      this.feedback = this.sliding ? `${took} ${DRIFT_NOW}` : `${took} Mais uma vez: solte e pise de novo.`;
      this.count();
    }
  }

  private slide(car: CarSnapshot, drift: DriftMeter): void {
    if (!this.holding) {
      if (this.armed && drift.abs >= ANGLE && drift.abs < 90 && car.speed > 3) {
        this.armed = false;
        this.entry = car.boost;
        if (car.boost < READY)
          return this.result(
            false,
            `O carro saiu de lado com o turbo em ${pct(car.boost)}. Pise mais cedo, ainda reto.`,
          );
        this.holding = true;
        this.held = 0;
        // A confirmação do drift vem 0,3 s depois do ângulo
        this.gap = -0.3;
        this.lowest = car.boost;
        this.feedback = `Entrou com ${pct(car.boost)} de turbo. Segure o drift por ${HOLD} s sem esvaziar.`;
      }
      this.calm = drift.abs < 10 && car.speed > 3 ? this.calm + FRAME : 0;
      if (this.calm > 0.4) this.armed = true;
      return;
    }
    if (drift.spun)
      return this.result(
        false,
        'O carro rodou: a força chegou toda de uma vez. Alivie um pouco quando ela vier.',
      );
    this.held += FRAME;
    this.lowest = Math.min(this.lowest, car.boost);
    this.gap = drift.drifting ? 0 : this.gap + FRAME;
    if (this.lowest < LOW)
      this.result(
        false,
        `O turbo caiu para ${pct(this.lowest)} no meio do drift. Alivie o acelerador por menos tempo.`,
      );
    else if (this.gap > GAP)
      this.result(false, `O drift durou ${nf(this.held - this.gap, 1)} s. Continue acelerando.`);
    else if (this.held >= HOLD && drift.drifting)
      this.result(
        true,
        `Certo: entrou com ${pct(this.entry)} de turbo e não deixou cair de ${pct(this.lowest)}.`,
      );
  }

  private result(ok: boolean, said: string): void {
    this.holding = false;
    this.calm = 0;
    this.tries.add(ok);
    const { hits } = this.tries;
    this.done = hits >= this.need;
    this.count();
    this.feedback = this.done
      ? `${said} Você já pisa antes de precisar da força.`
      : ok
        ? `${said} Faltam ${this.need - hits}. Endireite e faça de novo.`
        : said;
  }
  private count(): void {
    this.progress = this.done ? 1 : (this.fills + this.tries.hits) / (FILLS + this.need);
  }
}

/** Trajetórias medidas na simulação: encher em linha reta e, na última vez, emendar com o drift. */
const FILL: Path = [
  [0, 0],
  [60, 0],
];
const SLIDE: Path = [
  [0, 0],
  [30, 0],
  [42, 3],
  [55, 11],
  [66, 25],
  [73, 42],
  [75, 60],
  [72, 75],
];

/** Esvazia e enche em linha reta; depois, acelera reto até o turbo encher e só então vira. */
export class TurboDemo extends Pilot {
  private side = 0;
  /** O turbo já esvaziou: hora de pisar. */
  private empty = false;
  constructor(private readonly check: { done: boolean; sliding: boolean; last: boolean }) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > 120) return false;
    const k = this.keys;
    const t = this.inPhase;
    if (this.phase === 0) {
      this.side = this.prepare(car, 11, this.check.last ? SLIDE : FILL);
      // Só toques curtos: encher pela metade no caminho pareceria uma tentativa
      if (car.boost > 0.35) k.throttle = 0;
      if (this.side !== 0) {
        this.empty = false;
        this.go(1);
      }
    } else if (this.phase === 1) {
      // Reto: solta até esvaziar e pisa até encher
      if (t > 0.3 && car.boost < 0.05) this.empty = true;
      if (this.check.sliding) this.go(2);
      else if (this.empty) k.throttle = 1;
      if (this.empty && car.boost > 0.9) this.go(this.check.sliding ? 2 : 0);
      else if (t > 6) this.go(0);
    } else if (this.phase === 2) {
      k.throttle = 1;
      if (car.boost > 0.65) k.steer = this.side;
      if (this.angle * this.side > 22) this.go(3);
      else if (t > 5) this.go(0);
    } else {
      this.hold(this.side, 36);
      if (t > 3.2 || this.angle * this.side < 8) this.go(0);
    }
    return true;
  }
}

export function turboLesson(): Lesson {
  // Um drift certo mostra o que fazer; três deixariam a demonstração longa
  const demoCheck = new TurboCheck(1);
  return { def, check: new TurboCheck(), demoCheck, demo: new TurboDemo(demoCheck) };
}
