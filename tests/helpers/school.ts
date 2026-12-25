import {
  ASSIST_PRESETS,
  BASE_SETUP,
  type AssistConfig,
  type DemoDriver,
  type SetupParams,
  type TrackDef,
  type Weather,
} from '../../src/contracts';
import { createMode, type SchoolMode } from '../../src/modes';
import { PATIO } from '../../src/world/patio';
import { Rig } from './record';

export interface Lesson {
  mode: SchoolMode;
  seconds: number;
}

/** Faz uma lição na física real, do jeito que o laço do jogo faz. Sem `driver`, roda a demonstração. */
export function attend(
  lesson: number,
  seconds: number,
  o: {
    driver?: DemoDriver;
    touch?: boolean;
    assist?: AssistConfig;
    track?: TrackDef;
    seed?: number;
    weather?: Weather;
    setup?: Partial<SetupParams>;
  } = {},
): Lesson {
  const assist = o.assist ?? ASSIST_PRESETS.iniciante;
  const track = o.track ?? PATIO;
  const setup: SetupParams = { ...BASE_SETUP, ...o.setup };
  const mode = createMode('escola', {
    track,
    lesson,
    context: () => ({ setup, assists: assist, weather: o.weather ?? 'seco' }),
    ...(o.touch ? { touch: true } : {}),
    ...(o.seed === undefined ? {} : { seed: o.seed }),
  });
  if (o.driver) mode.practice();
  const { def } = mode.view.lesson;
  const rig = new Rig({
    track,
    assist,
    spawn: def.spawn,
    setup: { ...def.setup, ...o.setup },
    ...(o.weather ? { weather: o.weather } : {}),
  });
  mode.reset();
  let n = 0;
  for (; n < seconds * 60; n++) {
    const driver = o.driver ?? mode.demo;
    if (!driver || !rig.tick(driver)) break;
    mode.step(rig.frame);
    if (mode.view.lesson.progress === 1) break;
  }
  rig.dispose();
  return { mode, seconds: n / 60 };
}
