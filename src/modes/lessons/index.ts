import type { LessonDef, TrackDef } from '../../contracts';
import type { RunContext } from '../compare';
import { circleLesson } from './circle';
import { donutLesson } from './donut';
import { eightLesson } from './eight';
import { handbrakeLesson } from './handbrake';
import { labLesson } from './lab';
import type { Lesson } from './lesson';
import { linkedLesson } from './linked';
import { Pilot } from './pilot';
import { startsLesson } from './starts';
import { turboLesson } from './turbo';
import { weightLesson } from './weight';

export { LabCheck, QUESTIONS, type Question, type QuizView } from './lab';
export type { Lesson, LessonCheck } from './lesson';

export const LESSON_COUNT = 9;
export interface LessonOptions {
  /** Área da lição: o circuito na 7, o pátio nas outras. */
  track: TrackDef;
  /** Ajuste, ajudas e clima em uso agora. A lição 8 compara voltas com eles. */
  context: () => RunContext;
  /** A demonstração da 6 troca a embreagem pelo freio de mão, que existe no toque. */
  touch?: boolean;
  /** Muda a ordem dos pedidos nas lições 1 e 6. */
  seed?: number;
}

export function createLesson(number: number, o: LessonOptions): Lesson {
  const lesson = build(number, o);
  if (lesson.demo instanceof Pilot) lesson.demo.cones = o.track.cones;
  return lesson;
}

function build(number: number, o: LessonOptions): Lesson {
  switch (number) {
    case 1:
      return weightLesson(o.seed);
    case 2:
      return donutLesson();
    case 3:
      return circleLesson();
    case 4:
      return handbrakeLesson();
    case 5:
      return eightLesson();
    case 6:
      return startsLesson(o.touch, o.seed);
    case 7:
      return linkedLesson(o.track);
    case 8:
      return labLesson(o.context);
    case 9:
      return turboLesson();
    default:
      throw new RangeError(`Lição ${number} não existe`);
  }
}

/** Descrição das lições para o menu. Sem circuito, a 7 fica de fora. */
export function listLessons(patio: TrackDef, circuit: TrackDef | null): LessonDef[] {
  const context = (): RunContext => {
    throw new Error('A lista não mede voltas');
  };
  const defs: LessonDef[] = [];
  for (let n = 1; n <= LESSON_COUNT; n++) {
    const track = n === 7 ? circuit : patio;
    if (track) defs.push(createLesson(n, { track, context }).def);
  }
  return defs;
}
