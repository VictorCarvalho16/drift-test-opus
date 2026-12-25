import { ASSIST_PRESETS, radToDeg, type AssistConfig, type CarSnapshot } from '../../src/contracts';
import { script, type DriveOptions, type Keys } from './record';

export interface Mistake {
  /** Causa conhecida, por construção. */
  rule: string;
  /** 20 variações de velocidade, ajuda, lado, potência e momento do erro. */
  run: (i: number) => { driver: ReturnType<typeof script>; options: DriveOptions };
}
const { iniciante, intermediario, simulacao } = ASSIST_PRESETS;
const either = (i: number): AssistConfig => (i % 2 ? iniciante : intermediario);

type Plan = (
  i: number,
  side: 1 | -1,
) => { seconds: number; keys: (t: number, angle: number, car: CarSnapshot) => Keys } & DriveOptions;
const mistake = (rule: string, plan: Plan): Mistake => ({
  rule,
  run(i) {
    const side = Math.floor(i / 2) % 2 ? -1 : 1;
    const { seconds, keys, ...options } = plan(i, side);
    // O roteiro é escrito para a esquerda; o lado espelha a direção e o ângulo
    const driver = script(seconds, (t, car) => {
      const k = keys(t, radToDeg(car.driftAngle) * side, car);
      return { ...k, steer: (k.steer ?? 0) * side };
    });
    return { driver, options };
  },
});

/** Um erro por roteiro. O que o piloto faz de errado define o rótulo, não o que o treinador responde. */
export const MISTAKES: Mistake[] = [
  mistake('R1', (i) => {
    // Acelerador e direção no fundo o tempo todo, a partir de um ângulo já grande
    let past = false;
    return {
      seconds: 5,
      assist: simulacao,
      setup: { powerCv: 380 + (i % 4) * 20 },
      speed: 11 + (i % 5) * 0.8,
      gear: 2,
      keys: (t, a) => {
        if (a > 48) past = true;
        return { handbrake: t < 0.35 ? 1 : 0, steer: past ? 0.2 : 1, throttle: t < 0.35 ? 0 : 1 };
      },
    };
  }),
  mistake('R2', (i) => ({
    seconds: 5,
    assist: simulacao,
    speed: 13 + (i % 5),
    gear: 2,
    keys: (t) => ({ steer: t < 1.6 + (i % 3) * 0.2 ? 1 : 0, throttle: 0.7, handbrake: t < 0.4 ? 1 : 0 }),
  })),
  mistake('R4', (i) => {
    let past = -1;
    return {
      seconds: 5,
      assist: simulacao,
      setup: { powerCv: 360 + (i % 5) * 20 },
      speed: 10.5 + (i % 4) * 0.7,
      gear: 2,
      keys: (t, a) => {
        if (past < 0 && a > 36 + (i % 3) * 3) past = t;
        return {
          handbrake: t < 0.35 ? 1 : 0,
          steer: past >= 0 ? 0 : 1,
          throttle: t < 0.35 || past >= 0 ? 0 : 1,
        };
      },
    };
  }),
  mistake('R6', (i) => ({
    seconds: 5,
    assist: either(i),
    speed: 9 + (i % 5),
    gear: 2,
    keys: (t) => ({ steer: t > 0.5 && t < 3 ? 1 : 0, throttle: 0.35 + (i % 4) * 0.08 }),
  })),
  mistake('R7', (i) => ({
    seconds: 5,
    assist: simulacao,
    speed: 9 + (i % 5) * 0.5,
    gear: 4,
    keys: (t) => ({ steer: t > 0.5 && t < 3.5 ? 1 : 0, throttle: 1 }),
  })),
  mistake('R8', (i) => ({
    seconds: 5,
    assist: intermediario,
    setup: { compoundRear: 3, powerCv: 170 + (i % 5) * 10 },
    speed: 12 + (i % 5),
    gear: 2,
    keys: (t) => ({ steer: t > 0.5 && t < 3.5 ? 1 : 0, throttle: 1 }),
  })),
  mistake('R10', (i) => ({
    seconds: 7,
    assist: either(i),
    speed: 15 + (i % 4),
    gear: 2,
    keys: (t) => ({
      steer: t < 3 || t > 4.4 ? 1 : 0,
      handbrake: t < 0.4 ? 1 : 0,
      throttle: t < 0.4 || (t > 3 && t < 4.5 + (i % 3) * 0.1) ? 0 : 1,
    }),
  })),
  mistake('R11', (i) => ({
    seconds: 6,
    assist: either(i),
    speed: 15 + (i % 4),
    gear: 2,
    keys: (t, a) => ({
      steer: t < 2.5 ? 1 : a > 6 ? -1 : 0,
      handbrake: t < 0.4 ? 1 : 0,
      throttle: t < 0.4 ? 0 : 1,
    }),
  })),
  mistake('R12', (i) => ({
    seconds: 5,
    assist: simulacao,
    speed: 20 + (i % 5),
    gear: 3,
    keys: (t) => ({ steer: t > 0.5 && t < 2.5 ? 1 : 0, throttle: 0.2 }),
  })),
  mistake('R15', (i) => ({
    seconds: 5,
    assist: iniciante,
    speed: 13 + (i % 4),
    gear: 2,
    keys: (t) => ({
      steer: 1,
      handbrake: t > 0.3 && t < 1.4 + (i % 5) * 0.15 ? 1 : 0,
      throttle: t > 1.6 ? 1 : 0,
    }),
  })),
  mistake('R16', (i) => ({
    seconds: 5,
    assist: iniciante,
    speed: 13 + (i % 4),
    gear: 2,
    keys: (t) => ({
      steer: t > 1.1 + (i % 3) * 0.1 && t < 2 ? 1 : 0,
      handbrake: t > 0.5 && t < 0.9 ? 1 : 0,
      throttle: t > 1 && t < 2 ? 1 : 0,
    }),
  })),
  mistake('R17', (i) => {
    // Tecla contrária e acelerador no fundo antes de o carro ficar reto
    let past = false;
    return {
      seconds: 6,
      assist: simulacao,
      setup: { powerCv: i % 3 ? 270 : 330 },
      speed: 11 + (i % 5) * 1.5,
      gear: 2,
      keys: (t, a) => {
        if (a > 20 + (i % 4) * 4) past = true;
        return { handbrake: t < 0.35 ? 1 : 0, steer: past ? -1 : 1, throttle: t < 0.35 ? 0 : 1 };
      },
    };
  }),
  mistake('R19', (i) => ({
    seconds: 4,
    assist: iniciante,
    speed: 12 + (i % 4),
    gear: 2,
    keys: (t) => ({
      steer: t > 0.3 ? 1 : 0,
      clutch: t > 0.8 && t < 1 + (i % 3) * 0.05 ? 1 : 0,
      throttle: t > 0.7 && t < 1.2 ? 0 : 0.4,
    }),
  })),
];
