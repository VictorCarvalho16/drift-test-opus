import type { CarSnapshot, LessonDef, TelemetryFrame } from '../../contracts';
import { FRAME } from '../drift';
import { nf } from '../text';
import { type Lesson, type LessonCheck } from './lesson';
import { Pilot } from './pilot';

const FRONT = 0.62;
const REAR = 0.53;
const OUTER = 0.65;
const EACH = 3;
/** Quanto tempo o peso precisa ficar lá, e o prazo de cada seta (s). */
const KEEP = 0.15;
const LIMIT = 8;

const def: LessonDef = {
  number: 1,
  title: 'O peso do carro',
  goal: 'Sentir que frear, acelerar e virar mudam o peso em cada pneu.',
  steps: [
    { keys: 'Aperte {throttle} até uns 40 km/h.', touch: 'Segure Acelerar até uns 40 km/h.' },
    {
      keys: 'Peso para a frente: aperte {brake}. Para trás: solte e aperte {throttle} de novo.',
      touch: 'Peso para a frente: Freio. Para trás: solte e segure Acelerar de novo.',
    },
    {
      keys: 'Peso para o lado: segure {left} ou {right}. O peso vai para o lado de fora da curva.',
      touch: 'Peso para o lado: segure ◀ ou ▶. O peso vai para o lado de fora da curva.',
    },
  ],
  criterion:
    'Três acertos seguidos de cada: frente com 62% do peso ao frear, traseira com 53% ao acelerar e lado de fora com 65% ao virar. Cada pedido vale por 8 s.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: 28, z: -72, heading: 0 },
};

type Ask = 'frear' | 'acelerar' | 'esquerda' | 'direita';
const ASKS: Record<Ask, string> = {
  frear: 'Agora: jogue o peso para a frente. Freie.',
  acelerar: 'Agora: jogue o peso para trás. Solte o acelerador e acelere de novo.',
  esquerda: 'Agora: vire para a esquerda. O peso vai para a direita.',
  direita: 'Agora: vire para a direita. O peso vai para a esquerda.',
};

export class WeightCheck implements LessonCheck {
  progress = 0;
  done = false;
  ask: Ask = 'frear';
  feedback = ASKS.frear;
  /** Acertos seguidos: frear, acelerar, virar. */
  private readonly hits = [0, 0, 0];
  private left = LIMIT;
  private kept = 0;
  /** O pedido só vale depois de o peso sair do lugar pedido. */
  private fresh = false;
  private turns = 0;

  constructor(private seed = 1) {}

  step({ car, raw }: TelemetryFrame): void {
    if (this.done) return;
    const [a, b, c, d] = car.wheels;
    const total = a.load + b.load + c.load + d.load;
    if (total < 1000) return;
    // Parado no começo não gasta o prazo
    if (car.speed > 3) this.left -= FRAME;
    const kind = this.ask === 'frear' ? 0 : this.ask === 'acelerar' ? 1 : 2;
    let share: number;
    let need: number;
    let asked: boolean;
    if (kind === 0) {
      share = (a.load + b.load) / total;
      need = FRONT;
      asked = raw.brake > 0.1;
    } else if (kind === 1) {
      share = (c.load + d.load) / total;
      need = REAR;
      asked = raw.throttle > 0.1;
    } else {
      const left = this.ask === 'esquerda';
      share = (left ? b.load + d.load : a.load + c.load) / total;
      need = OUTER;
      asked = left ? raw.steer > 0.1 : raw.steer < -0.1;
    }
    const there = share >= need && car.speed > 2;
    if (!there) this.fresh = true;
    this.kept = there && asked && this.fresh ? this.kept + FRAME : 0;
    if (this.kept >= KEEP) {
      this.hits[kind]++;
      this.next(`Isso: ${nf(share * 100)}% do peso ${PLACE[this.ask]}. `);
    } else if (this.left <= 0) {
      this.hits[kind] = 0;
      this.next(`O tempo desse pedido acabou: faltou peso ${PLACE[this.ask]}. `);
    }
  }

  restart(): void {
    this.left = LIMIT;
    this.kept = 0;
    this.fresh = false;
  }

  private next(said: string): void {
    this.progress = (this.hits[0] + this.hits[1] + this.hits[2]) / (3 * EACH);
    if (this.hits.every((h) => h >= EACH)) {
      this.done = true;
      this.feedback = `${said}Você moveu o peso para os quatro cantos do carro.`;
      return;
    }
    let kind: number;
    do {
      this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
      kind = (this.seed >>> 16) % 3;
    } while (this.hits[kind] >= EACH);
    this.ask = kind === 0 ? 'frear' : kind === 1 ? 'acelerar' : this.turns++ % 2 ? 'direita' : 'esquerda';
    this.restart();
    this.feedback = said + ASKS[this.ask];
  }
}
const PLACE: Record<Ask, string> = {
  frear: 'na frente',
  acelerar: 'atrás',
  esquerda: 'do lado direito',
  direita: 'do lado esquerdo',
};

/** Volta larga pela parte livre do pátio; a cada pedido, faz só aquele comando. */
class WeightDemo extends Pilot {
  private corner = 0;
  private seen = '';
  private static readonly PATH = [
    [28, 55],
    [-28, 55],
    [-28, -55],
    [28, -55],
  ];
  constructor(private readonly check: WeightCheck) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > 90) return false;
    const { ask, feedback } = this.check;
    if (feedback !== this.seen || (this.phase === 1 && (this.inPhase > 1.5 || car.speed < 5))) {
      this.seen = feedback;
      this.go(0);
    }
    const [x, z] = WeightDemo.PATH[this.corner];
    if (Math.hypot(x - car.position.x, z - car.position.z) < 14) this.corner = (this.corner + 1) % 4;
    const off = Math.abs(this.aimAt(car, x, z));
    this.pace(car, 11);
    if (this.phase === 0 && this.inPhase > 0.6 && car.speed > 9 && off < 15) this.go(1);
    if (this.phase === 0) return true;
    const k = this.keys;
    k.throttle = k.brake = k.steer = 0;
    if (ask === 'frear') k.brake = 1;
    else if (ask === 'acelerar') k.throttle = this.inPhase > 0.4 ? 1 : 0;
    else k.steer = ask === 'esquerda' ? 1 : -1;
    return true;
  }
}

export function weightLesson(seed?: number): Lesson {
  const check = new WeightCheck(seed);
  return { def, check, demo: new WeightDemo(check) };
}
