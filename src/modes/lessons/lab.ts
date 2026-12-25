import type { LessonDef, SetupParams, TelemetryFrame, TrackDef } from '../../contracts';
import { changedParams, sameAssists, RunTracker, type RunContext } from '../compare';
import { nf, PARAM_NAMES } from '../text';
import type { Lesson, LessonCheck } from './lesson';

const RIGHT = 4;
const LAPS = 3;
const CHANGES = 4;
const BETTER = 1.15;
/** Melhora mínima no tempo de drift bom por volta (s). */
const FLOOR = 1.5;

/** Um defeito só: pneu traseiro aderente demais para a potência do carro. */
export const BAD_SETUP: Partial<SetupParams> = { compoundRear: 3 };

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
      keys: 'Dê 3 voltas no círculo com o carro mal ajustado e repare no defeito.',
      touch: 'Dê 3 voltas no círculo com o carro mal ajustado e repare no defeito.',
    },
    {
      keys: 'Abra o Laboratório (O), mude um ajuste só e dê mais 3 voltas para medir.',
      touch: 'Abra o Laboratório, mude um ajuste só e dê mais 3 voltas para medir.',
    },
  ],
  criterion:
    'Acertar 4 de 5 previsões e consertar o carro em até 4 mudanças: a mediana de 3 voltas no círculo precisa ter 15% (e 1,5 s) a mais de drift entre 20° e 45°.',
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
    text: 'Diferencial aberto no lugar do LSD. O que as rodas traseiras fazem em curva fechada?',
    options: ['Giram sempre juntas', 'Travam', 'A roda de dentro gira sozinha'],
    right: 2,
    why: 'O diferencial aberto manda a força para a roda mais leve, e ela patina sozinha.',
  },
  {
    change: { camberFrontDeg: -8 },
    text: 'Camber dianteiro de -4° para -8°. O que acontece com a aderência máxima da frente?',
    options: ['Aumenta', 'Diminui', 'Não muda'],
    right: 1,
    why: 'Um pouco de camber ajuda. Demais, o pneu apoia só na borda e segura menos.',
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
  private readonly runs: RunTracker;
  private base: RunContext | null = null;
  private baseTime = 0;
  private now: RunContext | null = null;
  private times: number[] = [];
  private changes = 0;
  private together = 0;

  constructor(track: TrackDef, context: () => RunContext) {
    this.runs = new RunTracker(track, context);
  }

  /** Resposta do jogador (0 a 2). Devolve se acertou. */
  answer(option: number): boolean {
    const q = this.quiz.question;
    if (!q) return false;
    const ok = option === q.right;
    const said = `${ok ? 'Certo' : `Não: ${q.options[q.right].toLowerCase()}`}. ${q.why}`;
    this.quiz.index++;
    if (ok) this.quiz.right++;
    this.quiz.question = QUESTIONS[this.quiz.index] ?? null;
    if (this.quiz.question) this.feedback = said;
    else if (this.quiz.right >= RIGHT)
      this.feedback = `${said} ${this.quiz.right} de ${QUESTIONS.length}. Agora dê ${LAPS} voltas no círculo com este carro mal ajustado.`;
    else {
      this.feedback = `${said} Foram ${this.quiz.right} de ${QUESTIONS.length}; precisa de ${RIGHT}. Vamos de novo.`;
      this.quiz.index = this.quiz.right = 0;
      this.quiz.question = QUESTIONS[0];
    }
    this.count();
    return ok;
  }

  restart(): void {
    this.runs.reset();
  }

  step(frame: TelemetryFrame): void {
    if (this.done || this.quiz.question) return;
    const run = this.runs.step(frame);
    if (!run) return;
    const last = this.now ?? this.base;
    if (last && (!sameAssists(run.assists, last.assists) || run.weather !== last.weather)) {
      this.base = this.now = null;
      this.times = [];
      this.changes = 0;
      this.feedback =
        'As ajudas ou o clima mudaram, e isso também muda o carro. Meça de novo desde o começo.';
    }
    const moved = last ? changedParams(last.setup, run.setup) : [];
    if (moved.length > 0) {
      // Trocar o carro antes da primeira medida não conta como conserto
      if (this.base) this.changes += moved.length;
      this.together = moved.length;
      this.times = [];
      this.now = run;
    } else if (!this.base && this.times.length === 0) this.now = run;
    this.times.push(run.metrics.driftSeconds);
    const good = nf(run.metrics.driftSeconds, 1);
    if (this.times.length < LAPS)
      this.feedback = `Volta ${this.times.length} de ${LAPS}: ${good} s de drift entre 20° e 45°.`;
    else this.judge(median(this.times));
    this.count();
  }

  private judge(time: number): void {
    const now = this.now!;
    this.times = [];
    if (!this.base) {
      this.base = now;
      this.baseTime = time;
      this.feedback = `Medido: ${nf(time, 1)} s de drift bom por volta. A traseira quase não solta. Que ajuste muda isso? Mude um só e dê mais ${LAPS} voltas.`;
      return;
    }
    const changed = changedParams(this.base.setup, now.setup);
    const what = changed.length === 1 ? PARAM_NAMES[changed[0]] : 'os ajustes';
    const numbers = `de ${nf(this.baseTime, 1)} s para ${nf(time, 1)} s de drift bom por volta`;
    if (this.changes > CHANGES) {
      this.base = this.now = null;
      this.changes = 0;
      this.feedback = `Já foram mais de ${CHANGES} mudanças. Volte ao carro mal ajustado e meça de novo.`;
    } else if (time >= this.baseTime * BETTER && time - this.baseTime >= FLOOR) {
      this.done = true;
      this.feedback = `Consertado em ${this.changes} ${this.changes === 1 ? 'mudança' : 'mudanças'}: ${numbers}. ${
        this.together > 1
          ? 'Você mudou mais de uma coisa junta, então não dá para saber qual ajudou.'
          : `Foi ${what}.`
      }`;
    } else if (this.together > 1)
      this.feedback = `Foi ${numbers}. Você mudou ${this.together} ajustes juntos: não dá para saber o que cada um fez. Mude um por vez.`;
    else if (changed.length === 0)
      this.feedback = 'O ajuste é o mesmo da primeira medida. Mude um só e meça de novo.';
    else
      this.feedback = `Foi ${numbers}: ainda não resolveu. O defeito é a traseira que não solta: pense em pneu e em força.`;
  }

  private count(): void {
    const quiz = this.quiz.index / QUESTIONS.length;
    const base = this.base ? 1 : this.quiz.question ? 0 : this.times.length / LAPS;
    const fix = this.base ? this.times.length / LAPS : 0;
    this.progress = this.done ? 1 : 0.3 * quiz + 0.3 * base + 0.39 * fix;
  }
}
const median = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

export function labLesson(track: TrackDef, context: () => RunContext): Lesson & { check: LabCheck } {
  return { def, check: new LabCheck(track, context), demo: null };
}
