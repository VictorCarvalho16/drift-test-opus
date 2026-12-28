import {
  BASE_SETUP,
  type CarSnapshot,
  type LessonDef,
  type SetupParams,
  type TelemetryFrame,
} from '../../contracts';
import { changedParams, sameAssists, type RunContext } from '../compare';
import { FRAME, type DriftMeter } from '../drift';
import { nf, PARAM_NAMES } from '../text';
import { RING } from './circle';
import type { Lesson, LessonCheck } from './lesson';
import { Pilot } from './pilot';

const RIGHT = 4;
const CHANGES = 4;
/** Duração de uma medida, contada a partir do primeiro drift firme na faixa (s). */
const TEST = 30;
/** Consertado: metade da medida em drift bom e 50% a mais que com o carro mal ajustado. */
const ENOUGH = 15;
const BETTER = 1.5;
/** Quem segura isto com o carro ruim já compensa o defeito: o tempo não mostra mais a diferença. */
const MASTER = 26;

/** Igual ao preset Mal ajustado da simulação (um teste confere): frente rígida demais na rolagem. */
export const BAD_SETUP: Partial<SetupParams> = {
  springFront: 110,
  springRear: 35,
  arbFront: 800,
  arbRear: 0,
};
/** O carro da lição inteiro: só ele serve de base para dizer que algo foi consertado. */
const LESSON_CAR: SetupParams = { ...BASE_SETUP, ...BAD_SETUP };
const GET_IT = 'Volte à tela da lição e use "Recomeçar do zero": ele devolve o carro mal ajustado.';

const def: LessonDef = {
  number: 8,
  title: 'Laboratório',
  goal: 'Ligar o que o carro faz ao ajuste que causa, mudando uma coisa por vez.',
  steps: [
    {
      keys: 'Responda 5 perguntas: o que muda no carro com cada ajuste?',
      touch: 'Responda 5 perguntas: o que muda no carro com cada ajuste?',
    },
    {
      keys: 'Tente segurar o drift no círculo por 30 s com o carro mal ajustado e repare no defeito.',
      touch: 'Tente segurar o drift no círculo por 30 s com o carro mal ajustado e repare no defeito.',
    },
    {
      keys: 'Abra o Laboratório ({lab}), mude um ajuste e meça mais 30 s no círculo.',
      touch: 'Abra o Laboratório, mude um ajuste e meça mais 30 s no círculo.',
    },
  ],
  criterion:
    'Acertar 4 de 5 previsões e consertar o carro em até 4 mudanças: em 30 s no círculo, 15 s ou mais de drift entre 20° e 45°, e 50% a mais do que com o carro mal ajustado.',
  simplified: 'Os pneus do jogo têm só três níveis de aderência e não esquentam nem gastam.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: 40, z: -62, heading: 0 },
  setup: BAD_SETUP,
};

export interface Question {
  /** Mudança feita a partir do ajuste de fábrica. Um teste confere cada efeito na simulação. */
  change: Partial<SetupParams>;
  text: string;
  options: readonly [string, string, string];
  right: 0 | 1 | 2;
  why: string;
}
export const QUESTIONS: readonly Question[] = [
  {
    change: { compoundRear: 3 },
    text: 'Pneus traseiros com mais aderência (nível 2 para 3). O que acontece ao acelerar em curva?',
    options: ['A traseira demora mais para soltar', 'A traseira solta mais fácil', 'Só a frente muda'],
    right: 0,
    why: 'Mais aderência atrás pede mais força do motor para o pneu escorregar.',
  },
  {
    change: { powerCv: 400 },
    text: 'Potência de 270 para 400 cv. O que muda no acelerador?',
    options: ['Precisa de mais acelerador para soltar a traseira', 'Precisa de menos', 'Não muda'],
    right: 1,
    why: 'Com mais força, a mesma posição do pedal já passa do limite do pneu.',
  },
  {
    change: { diff: 'open' },
    text: 'Diferencial aberto no lugar do LSD. O que as rodas traseiras fazem ao acelerar forte em curva fechada?',
    options: ['Giram sempre juntas', 'Travam', 'A roda de dentro gira sozinha'],
    right: 2,
    why: 'O diferencial aberto dá força quase igual às duas rodas. A de dentro está leve e patina com pouca força; aí a de fora também não recebe mais.',
  },
  {
    change: { arbRear: 800 },
    text: 'Barra traseira muito mais rígida. Para onde vai o equilíbrio do carro em curva?',
    options: ['A frente escorrega mais', 'A traseira solta mais fácil', 'Não muda'],
    right: 1,
    why: 'A barra joga mais peso em uma roda só daquele eixo, e o eixo perde aderência. O lado mais rígido solta antes.',
  },
  {
    change: { finalDrive: 4.7 },
    text: 'Relação final mais curta (4,1 para 4,7). O que muda em cada marcha?',
    options: ['Mais força na roda e menos velocidade máxima', 'Mais velocidade máxima', 'Só o som muda'],
    right: 0,
    why: 'A relação curta multiplica mais o torque, mas o motor chega ao limite mais cedo.',
  },
];

/** O que a interface mostra na parte de perguntas. */
export interface QuizView {
  /** 0 a 4; igual a `total` quando acabou. */
  index: number;
  total: number;
  right: number;
  question: Question | null;
}

export class LabCheck implements LessonCheck {
  progress = 0;
  feedback = 'Primeiro, 5 previsões. Escolha uma resposta antes de testar.';
  done = false;
  readonly quiz: QuizView = { index: 0, total: QUESTIONS.length, right: 0, question: QUESTIONS[0] };
  /** Medida em curso: tempo passado e tempo em drift bom (s). `null` antes do primeiro drift. */
  private test: { car: RunContext; time: number; good: number } | null = null;
  private base: { car: RunContext; good: number } | null = null;
  private last: RunContext | null = null;
  private changes = 0;
  private second = 0;
  /** Tempo até conferir o carro de novo, depois de recusar uma medida (s). */
  private wait = 0;

  constructor(private readonly context: () => RunContext) {}

  /** Recomeço da lição: quem já passou nas perguntas não responde de novo. */
  resume(quiz: QuizView): void {
    if (quiz.question) return;
    Object.assign(this.quiz, quiz);
    this.feedback = 'Perguntas feitas. Agora faça drift no círculo com este carro mal ajustado.';
    this.count();
  }

  /** Resposta do jogador (0 a 2). Devolve se acertou. */
  answer(option: number): boolean {
    const q = this.quiz.question;
    if (!q) return false;
    const ok = option === q.right;
    const said = `${ok ? 'Certo.' : `Não. A resposta é: ${q.options[q.right].toLowerCase()}.`} ${q.why}`;
    this.quiz.index++;
    if (ok) this.quiz.right++;
    this.quiz.question = QUESTIONS[this.quiz.index] ?? null;
    if (this.quiz.question) this.feedback = said;
    else if (this.quiz.right >= RIGHT)
      this.feedback = `${said} ${this.quiz.right} de ${QUESTIONS.length}. Agora faça drift no círculo com este carro mal ajustado.`;
    else {
      this.feedback = `${said} Foram ${this.quiz.right} de ${QUESTIONS.length}; precisa de ${RIGHT}. Vamos de novo.`;
      this.quiz.index = this.quiz.right = 0;
      this.quiz.question = QUESTIONS[0];
    }
    this.count();
    return ok;
  }

  restart(): void {
    this.test = null;
    this.wait = 0;
    this.count();
  }

  step({ car }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done || this.quiz.question) return;
    const r = Math.hypot(car.position.x - RING.x, car.position.z - RING.z);
    const inside = drift.drifting && r > RING.inner && r < RING.outer;
    if (!this.test) {
      this.wait -= FRAME;
      if (!inside || this.wait > 0) return;
      const now = this.context();
      if (!this.allows(now)) {
        this.wait = 1;
        this.count();
        return;
      }
      this.test = { car: { ...now, setup: { ...now.setup }, assists: { ...now.assists } }, time: 0, good: 0 };
      this.second = 0;
    }
    const { test } = this;
    test.time += FRAME;
    if (inside && drift.abs >= 20 && drift.abs <= 45) test.good += FRAME;
    if (test.time >= TEST) {
      this.test = null;
      this.judge(test.car, test.good);
      this.count();
    } else if (test.time >= this.second + 1) {
      this.second++;
      this.feedback = `Medindo: ${nf(test.good)} s de drift bom em ${this.second} de ${TEST} s.`;
      this.count();
    }
  }

  /** A primeira medida só vale com o carro da lição. Confere antes, para não gastar 30 s à toa. */
  private allows(now: RunContext): boolean {
    const stale = this.base !== null && !sameConditions(now, this.base.car);
    if (stale) this.base = null;
    if (this.base || changedParams(LESSON_CAR, now.setup).length === 0) return true;
    this.feedback = `${
      stale ? 'As ajudas ou o clima mudaram, então a primeira medida não vale mais, e este' : 'Este'
    } não é o carro da lição. ${GET_IT} Meça ele primeiro.`;
    return false;
  }

  private judge(car: RunContext, good: number): void {
    const now = this.context();
    if (changedParams(car.setup, now.setup).length > 0 || !sameConditions(car, now)) {
      this.feedback = 'O carro ou as ajudas mudaram no meio da medida. Meça de novo.';
      return;
    }
    if (!this.base) {
      this.base = { car, good };
      this.last = car;
      this.changes = 0;
      this.feedback = `Medido: ${nf(good, 1)} s de drift bom em ${TEST} s. A frente é rígida demais e escorrega antes da traseira. Que ajuste muda isso? Mude um e meça.`;
      return;
    }
    const base = this.base.good;
    const moved = changedParams(this.last!.setup, car.setup);
    this.changes += moved.length;
    this.last = car;
    const changed = changedParams(this.base.car.setup, car.setup);
    const numbers = `de ${nf(base, 1)} s para ${nf(good, 1)} s de drift bom`;
    if (changed.length === 0) {
      this.feedback = `Este é o mesmo carro da primeira medida (${nf(good, 1)} s agora). Mude um ajuste e meça de novo.`;
      return;
    }
    if (this.changes > CHANGES) {
      this.base = null;
      this.feedback = `Já foram ${this.changes} mudanças, e o limite é ${CHANGES}. ${GET_IT}`;
      return;
    }
    if (base >= MASTER && good >= MASTER) {
      this.done = true;
      this.feedback = `Foi ${numbers}: você segura os dois carros, então o tempo não mostra a diferença. Compare na telemetria.`;
    } else if (good >= Math.max(ENOUGH, Math.min(MASTER, base * BETTER))) {
      this.done = true;
      const names = changed.map((id) => PARAM_NAMES[id]).join(' e ');
      this.feedback = `Consertado: ${numbers}. Ajustes mudados: ${names}.${
        moved.length > 1
          ? ' Você mudou mais de um de uma vez, então não dá para saber quanto cada um ajudou.'
          : ''
      }`;
    } else if (moved.length > 1)
      this.feedback = `Foi ${numbers}. Você mudou ${moved.length} ajustes de uma vez: não dá para saber o que cada um fez. Mude um por vez.`;
    else
      this.feedback = `Foi ${numbers}: ainda falta. Pense no equilíbrio entre a frente e a traseira. Restam ${CHANGES - this.changes} mudanças.`;
  }

  private count(): void {
    const quiz = this.quiz.question ? this.quiz.index / QUESTIONS.length : 1;
    const test = this.test ? this.test.time / TEST : 0;
    this.progress = this.done ? 1 : 0.3 * quiz + 0.3 * (this.base ? 1 : test) + 0.39 * (this.base ? test : 0);
  }
}
const sameConditions = (a: RunContext, b: RunContext): boolean =>
  sameAssists(a.assists, b.assists) && a.weather === b.weather;

/**
 * Mostra só o sintoma: direção e acelerador no fundo ao lado do círculo, e o carro abre em vez de derrapar.
 * Só vale com o controle de giro, que a demonstração usa: sem ele, este carro também sai de lado.
 * Com o carro Equilibrado, as mesmas teclas soltam a traseira (um teste confere).
 */
export class LabDemo extends Pilot {
  protected decide(car: CarSnapshot): boolean {
    if (this.phase === 0) {
      this.pace(car, 12);
      if (car.position.z > RING.z - 4) this.go(1);
      return this.clock < 15;
    }
    if (this.inPhase < 4) {
      this.keys.steer = 1;
      this.keys.throttle = 1;
    } else this.keys.brake = 1;
    return this.inPhase < 5.5;
  }
}
const WATCH =
  'O defeito é deste carro, de propósito. Repare: direção toda virada, acelerador no fundo, e ele abre a curva em vez de derrapar. Com as mesmas teclas e ajudas, o Equilibrado derrapa. Descobrir a causa é a sua tarefa.';

export function labLesson(context: () => RunContext): Lesson & { check: LabCheck } {
  return { def, check: new LabCheck(context), demo: new LabDemo(), watch: WATCH };
}
