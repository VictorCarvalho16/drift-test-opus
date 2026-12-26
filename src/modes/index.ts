/**
 * Regras de jogo sobre a telemetria. Uso no laço principal:
 *
 *   const mode = createMode('escola', { track, context, lesson: 3 });
 *   const frame: TelemetryFrame = { car: cur, raw, assist: driver.report }; // `car` aponta para o estado atual
 *   // ao pôr o carro na largada:                 mode.reset(cur); recorder.clear(); runs.reset();
 *   // antes de cada passo da física, na escola:  if (mode.demo && !mode.demo.control(cur, raw)) { mode.practice(); ...largada }
 *   // a cada 4 passos (TELEMETRY_RATE):          recorder.push(frame); mode.step(frame); const run = runs.step(frame);
 *   // ao parar:                                  session.add(coach(recorder, setup), setup)
 *
 * Durante a demonstração use DEMO_ASSISTS e o ajuste BASE_SETUP + `def.setup`.
 */
import type { GameMode, ModeView } from '../contracts';
import { ChallengeMode } from './score';
import { SchoolMode } from './school';
import type { LessonOptions } from './lessons';

export { coach, CoachSession, withGoal } from '../coach';
export { compareRuns, measureRun, MIN_RUNS, positionsOf, RunTracker, type RunContext } from './compare';
export { LESSON_COUNT, listLessons, type Question, type QuizView } from './lessons';
export { createFrame, Recorder } from './recorder';
export {
  lanesOf,
  linkedCorners,
  RouteLine,
  sectorMarks,
  SECTORS,
  type SectorMark,
  ZONE_BAND,
  zonesOf,
  type LanePoint,
  type Zone,
} from './route';
export { DEMO_ASSISTS, SchoolMode } from './school';
export { ChallengeMode, SCORE, ScoreKeeper } from './score';
export { sectionFor, type Section } from './section';

/** Treino livre: sem regra nenhuma. */
class FreeMode implements GameMode {
  readonly view: ModeView = { mode: 'livre' };
  reset(): void {}
  step(): void {}
}

export interface ModeOptions extends LessonOptions {
  /** Lição de 1 a 8. */
  lesson?: number;
  /** Recorde salvo desta pista e nível de ajuda. */
  best?: number;
}
export function createMode(id: 'escola', o: ModeOptions): SchoolMode;
export function createMode(id: 'desafio', o: ModeOptions): ChallengeMode;
export function createMode(id: 'livre', o: ModeOptions): GameMode;
export function createMode(id: ModeView['mode'], o: ModeOptions): GameMode {
  if (id === 'escola') return new SchoolMode(o.lesson ?? 1, o);
  if (id === 'desafio') return new ChallengeMode(o.track, o.best);
  return new FreeMode();
}
export { cornerGrades, curveAhead, TransitionMeter, transitionsOf, type CornerGrade } from './analysis';
