import { beforeAll, test, expect } from 'vitest';
import { neutralControls, type DemoDriver } from '../src/contracts';
import { DEMO_ASSISTS } from '../src/modes';
import { EightCheck, EightDemo, EIGHT } from '../src/modes/lessons/eight';
import { linkedLesson } from '../src/modes/lessons/linked';
import { FAROL } from '../src/world/farol';
import { PATIO } from '../src/world/patio';
import { DT } from '../src/sim';
import { initPhysics } from './helpers/drive';
import { attend } from './helpers/school';
beforeAll(initPhysics);

function delayed(driver: DemoDriver): DemoDriver {
  const queue = Array.from({ length: Math.round(0.2 / DT) }, () => neutralControls());
  let i = 0;
  return {
    control(car, out) {
      Object.assign(out, queue[i]);
      const more = driver.control(car, queue[i]);
      i = (i + 1) % queue.length;
      return more;
    },
  };
}
test.each([5, 7])(
  'lição %i em prática com atraso de 200 ms',
  (lesson) => {
    expect(EIGHT[1].z - EIGHT[0].z).toBe(46);
    const pilot = lesson === 5 ? new EightDemo(new EightCheck(), 150) : linkedLesson(FAROL).demo!;
    let best = 0;
    const { mode, seconds } = attend(lesson, 150, {
      track: lesson === 5 ? PATIO : FAROL,
      assist: DEMO_ASSISTS,
      driver: delayed(pilot),
      each: (_, m) => {
        best = Math.max(best, m.view.lesson.progress);
      },
    });
    console.log({ lesson, seconds, best, feedback: mode.view.lesson.feedback });
    if (lesson === 5) {
      expect(best).toBe(1);
      expect(seconds).toBeLessThan(150);
    } else expect(best).toBeGreaterThanOrEqual(0.8);
  },
  30000,
);
