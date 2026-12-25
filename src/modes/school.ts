import {
  ASSIST_PRESETS,
  type AssistConfig,
  type DemoDriver,
  type GameMode,
  type LessonView,
  type ModeView,
  type TelemetryFrame,
} from '../contracts';
import { DriftMeter } from './drift';
import { createLesson, LabCheck, type Lesson, type LessonOptions, type QuizView } from './lessons';

/** As demonstrações foram ajustadas com estas ajudas; com outras, podem não cumprir o critério. */
export const DEMO_ASSISTS: AssistConfig = ASSIST_PRESETS.iniciante;

/** Uma lição da Escola: demonstração, prática e conclusão. */
export class SchoolMode implements GameMode {
  readonly view: Extract<ModeView, { mode: 'escola' }>;
  private readonly shown: LessonView;
  private readonly drift = new DriftMeter();
  private lesson: Lesson;

  constructor(
    readonly number: number,
    private readonly options: LessonOptions,
  ) {
    this.lesson = createLesson(number, options);
    const { def, check, demo, watch } = this.lesson;
    this.shown = {
      def,
      phase: demo ? 'demonstracao' : 'pratica',
      progress: check.progress,
      feedback: watch && demo ? watch : check.feedback,
    };
    this.view = { mode: 'escola', lesson: this.shown };
  }

  /** Quem dirige agora; `null` quando é a vez do jogador. */
  get demo(): DemoDriver | null {
    return this.shown.phase === 'demonstracao' ? this.lesson.demo : null;
  }
  /** Perguntas da lição 8; `null` nas outras. */
  get quiz(): QuizView | null {
    return this.lesson.check instanceof LabCheck ? this.lesson.check.quiz : null;
  }
  /** Responde a pergunta atual da lição 8 (opção de 0 a 2). */
  answer(option: number): boolean {
    const { check } = this.lesson;
    const ok = check instanceof LabCheck && check.answer(option);
    this.show();
    return ok;
  }

  /** Recomeça a lição do zero. Quem chama devolve o carro à largada da lição. */
  practice(): void {
    this.open('pratica');
  }
  showDemo(): void {
    this.open(this.lesson.demo ? 'demonstracao' : 'pratica');
  }
  private open(phase: LessonView['phase']): void {
    this.lesson = createLesson(this.number, this.options);
    this.drift.reset();
    this.shown.phase = phase;
    this.show();
  }

  reset(): void {
    this.drift.reset();
    this.lesson.check.restart();
    this.show();
  }
  step(frame: TelemetryFrame): void {
    this.drift.step(frame.car);
    this.lesson.check.step(frame, this.drift);
    this.show();
  }
  private show(): void {
    const { check, watch } = this.lesson;
    this.shown.progress = check.progress;
    this.shown.feedback = this.shown.phase === 'demonstracao' && watch ? watch : check.feedback;
    if (check.done && this.shown.phase === 'pratica') this.shown.phase = 'concluida';
  }
}
