import {
  ASSIST_PRESETS,
  radToDeg,
  type AssistConfig,
  type CarSnapshot,
  type DemoDriver,
  type SetupParams,
  type Weather,
} from '../../src/contracts';
import { SETUP_PRESETS, type SetupPresetId } from '../../src/sim';
import { drive, type DriveOptions, type Keys, type Rig } from './record';

/**
 * Execuções que não serviram para calibrar o treinador: valores sorteados em faixas contínuas, roteiros que
 * reagem ao carro com atraso, outros ajustes, os dois lados e parte no molhado.
 */
export type Random = () => number;
/** Sorteio com semente (mulberry32). */
export function random(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const { iniciante, intermediario, simulacao } = ASSIST_PRESETS;
const preset = (id: SetupPresetId): SetupParams => SETUP_PRESETS.find((p) => p.id === id)!.params;

/** O que se viu de fora: basta para saber se o erro pedido aconteceu mesmo. */
export interface Outcome {
  spun: boolean;
  /** Maior ângulo para o lado do roteiro e para o outro (graus). */
  max: number;
  other: number;
  /** Ficou acima de 15° por 0,5 s ou mais e depois voltou a menos de 8° sem rodar. */
  died: boolean;
  /** Idas e vindas do ângulo de 12° ou mais, sem passar para o outro lado. */
  waves: number;
  /** Lado para o qual rodou: 1 = o do roteiro. */
  way: number;
  /** Maior tempo de 15° em um lado a 15° no outro (s). */
  swap: number;
}
interface Case {
  seconds: number;
  /** Teclas para um drift à esquerda; `seen` é o ângulo com o atraso de reação, `now` o atual. */
  keys(t: number, seen: number, now: number, car: CarSnapshot): Keys;
  options: DriveOptions;
  happened(o: Outcome): boolean;
}
export interface Unseen {
  rule: string;
  make(r: Random): Case;
}
const between = (r: Random, a: number, b: number): number => a + r() * (b - a);
const pick = <T>(r: Random, list: readonly T[]): T => list[Math.floor(r() * list.length)];
const weather = (r: Random): Weather => (r() < 0.25 ? 'molhado' : 'seco');
const helped = (r: Random): AssistConfig => pick(r, [iniciante, intermediario]);
/** Entrada com freio de mão: puxa por `pull` segundos e volta a acelerar. */
const entry = (t: number, pull: number, gas = 1): Keys => ({
  handbrake: t < pull ? 1 : 0,
  throttle: t < pull ? 0 : gas,
  steer: 1,
});
/** Rodou para dentro da curva: para o outro lado, a causa seria a correção. */
const spun = (o: Outcome): boolean => o.spun && o.way > 0;
const died = (o: Outcome): boolean => o.died;
const never = (o: Outcome): boolean => o.max < 14 && o.other < 14;

export const UNSEEN: Unseen[] = [
  {
    // Acelerador no fundo do começo ao fim; a direção alivia, mas o pé não
    rule: 'R1',
    make: (r) => {
      const at = between(r, 38, 55);
      const pull = between(r, 0.3, 0.5);
      const easy = between(r, 0, 0.5);
      return {
        seconds: 5,
        keys: (t, seen) => ({ ...entry(t, pull), steer: seen > at ? easy : 1 }),
        options: {
          assist: simulacao,
          setup: { powerCv: between(r, 300, 480) },
          speed: between(r, 9, 19),
          gear: 2,
        },
        happened: spun,
      };
    },
  },
  {
    // Acelerador parcial e correção com muito atraso
    rule: 'R2',
    make: (r) => {
      const gas = between(r, 0.5, 0.8);
      const pull = between(r, 0.35, 0.6);
      const late = between(r, 0.5, 1.2);
      let since = -1;
      return {
        seconds: 5,
        keys: (t, _, now) => {
          if (since < 0 && now > 20) since = t;
          return { ...entry(t, pull, gas), steer: since >= 0 && t - since > late ? -1 : 1 };
        },
        options: { assist: simulacao, speed: between(r, 11, 20), gear: 2 },
        happened: spun,
      };
    },
  },
  {
    // Corrige na hora, mas o carro esterça pouco para o ângulo que pegou
    rule: 'R3',
    make: (r) => {
      const gas = between(r, 0.6, 0.8);
      const pull = between(r, 0.5, 0.9);
      let past = false;
      return {
        seconds: 5,
        keys: (t, seen) => {
          if (seen > 12) past = true;
          return past ? { steer: -1, throttle: gas } : entry(t, pull, gas);
        },
        options: {
          assist: simulacao,
          setup: { steerLockDeg: between(r, 35, 42), powerCv: between(r, 270, 420) },
          speed: between(r, 11, 20),
          gear: 2,
        },
        happened: spun,
      };
    },
  },
  {
    // Segura o drift e solta tudo com o ângulo subindo
    rule: 'R4',
    make: (r) => {
      const at = between(r, 32, 46);
      const pull = between(r, 0.3, 0.45);
      let off = false;
      return {
        seconds: 5,
        keys: (t, _, now) => {
          if (now > at) off = true;
          return off ? {} : entry(t, pull);
        },
        options: {
          assist: simulacao,
          setup: { powerCv: between(r, 280, 460) },
          speed: between(r, 9, 16),
          gear: 2,
        },
        happened: spun,
      };
    },
  },
  {
    // Contraesterço que fica apertado até o carro passar reto
    rule: 'R5',
    make: (r) => {
      const at = between(r, 28, 42);
      const pull = between(r, 0.35, 0.5);
      let off = -1;
      let done = false;
      return {
        seconds: 5,
        keys: (t, _, now) => {
          if (off < 0 && now > at) off = t;
          if (off >= 0 && now < 2) done = true;
          return done ? {} : off >= 0 ? { steer: -1, throttle: 0.3 } : entry(t, pull);
        },
        options: { assist: simulacao, speed: between(r, 13, 22), gear: pick(r, [2, 3]) },
        happened: (o) => o.other > 42,
      };
    },
  },
  {
    rule: 'R6',
    make: (r) => {
      const gas = between(r, 0.32, 0.66);
      const hold = between(r, 1.8, 3.5);
      return {
        seconds: 5,
        keys: (t) => (t > 0.4 && t < 0.4 + hold ? { steer: 1, throttle: gas } : { throttle: gas / 2 }),
        options: {
          assist: helped(r),
          setup: preset(pick(r, ['equilibrado', 'facil', 'velocidade'])),
          speed: between(r, 7, 13),
          gear: 2,
        },
        happened: never,
      };
    },
  },
  {
    rule: 'R7',
    make: (r) => {
      const hold = between(r, 2, 3.5);
      return {
        seconds: 5,
        keys: (t) => ({ steer: t > 0.4 && t < 0.4 + hold ? 1 : 0, throttle: 1 }),
        options: {
          assist: simulacao,
          setup: { finalDrive: between(r, 3.6, 4.5) },
          speed: between(r, 7, 13),
          gear: pick(r, [4, 5]),
        },
        happened: never,
      };
    },
  },
  {
    rule: 'R8',
    make: (r) => {
      const hold = between(r, 2, 3.5);
      return {
        seconds: 5,
        keys: (t) => ({ steer: t > 0.4 && t < 0.4 + hold ? 1 : 0, throttle: 1 }),
        options: {
          assist: pick(r, [intermediario, simulacao]),
          setup: { compoundRear: 3, compoundFront: pick(r, [2, 3]), powerCv: between(r, 160, 240) },
          speed: between(r, 10, 16),
          gear: 2,
        },
        happened: never,
      };
    },
  },
  {
    // Motor fraco: acelerador cheio, direção aliviada ao passar de um ângulo grande
    rule: 'R9',
    make: (r) => {
      const at = between(r, 22, 34);
      const pull = between(r, 0.4, 0.7);
      return {
        seconds: 7,
        keys: (t, seen) => ({ ...entry(t, pull), steer: seen > at ? 0 : 1 }),
        options: {
          assist: intermediario,
          setup: { powerCv: between(r, 130, 180), compoundRear: pick(r, [2, 3]) },
          speed: between(r, 13, 21),
          gear: pick(r, [2, 3]),
        },
        happened: died,
      };
    },
  },
  {
    // Para de acelerar por tempo demais e continua pedindo a curva
    rule: 'R10',
    make: (r) => {
      const at = between(r, 1.8, 3);
      const idle = between(r, 0.7, 1.4);
      const pull = between(r, 0.35, 0.5);
      return {
        seconds: 7,
        keys: (t, seen) =>
          t > at && t < at + idle
            ? { steer: r() < 0.5 ? 1 : 0 }
            : { ...entry(t, pull), steer: seen > 36 ? 0 : 1 },
        options: {
          assist: helped(r),
          setup: preset(pick(r, ['equilibrado', 'facil', 'angulo'])),
          speed: between(r, 12, 20),
          gear: 2,
        },
        happened: died,
      };
    },
  },
  {
    // Corrige com a tecla presa e o acelerador apertado
    rule: 'R11',
    make: (r) => {
      const at = between(r, 1.8, 3);
      const pull = between(r, 0.35, 0.5);
      return {
        seconds: 6,
        keys: (t, seen, now) =>
          t > at
            ? { steer: now > 9 && t < at + 3 ? -1 : 0, throttle: 0.8 }
            : { ...entry(t, pull), steer: seen > 36 ? 0 : 1 },
        options: {
          assist: helped(r),
          setup: preset(pick(r, ['equilibrado', 'facil', 'angulo'])),
          speed: between(r, 12, 20),
          gear: 2,
        },
        happened: died,
      };
    },
  },
  {
    rule: 'R12',
    make: (r) => {
      const hold = between(r, 0.9, 2.2);
      const gas = between(r, 0, 0.35);
      return {
        seconds: 5,
        keys: (t) => ({ steer: t > 0.4 && t < 0.4 + hold ? 1 : 0, throttle: gas }),
        options: {
          assist: pick(r, [iniciante, simulacao]),
          speed: between(r, 18.5, 28),
          gear: pick(r, [3, 4]),
        },
        happened: never,
      };
    },
  },
  {
    // Frente rígida, várias entradas na velocidade certa e com pouco acelerador
    rule: 'R13',
    make: (r) => {
      const gas = between(r, 0.7, 0.85);
      const every = between(r, 2.6, 3.4);
      return {
        seconds: 12,
        keys: (t, _, __, car) => ({
          steer: t % every > 1 ? 1 : 0,
          throttle: t % every > 1 ? gas : car.speed < 10 ? 1 : 0,
          brake: t % every < 0.9 && car.speed > 11 ? 0.6 : 0,
        }),
        options: {
          assist: pick(r, [iniciante, intermediario]),
          setup: { arbFront: between(r, 550, 800), arbRear: between(r, 0, 60) },
          speed: between(r, 9, 12),
          gear: 2,
        },
        happened: never,
      };
    },
  },
  {
    // Vaivém: aperta para um lado e para o outro no mesmo ritmo, sem esperar o carro responder
    rule: 'R14',
    make: (r) => {
      const pull = between(r, 0.35, 0.5);
      const start = between(r, 0.9, 1.6);
      const into = between(r, 0.3, 0.55);
      const back = between(r, 0.25, 0.45);
      const gas = between(r, 0.8, 1);
      return {
        seconds: 7,
        keys: (t) =>
          t < start ? entry(t, pull) : { steer: (t - start) % (into + back) < back ? -1 : 1, throttle: gas },
        options: {
          assist: helped(r),
          setup: preset(pick(r, ['equilibrado', 'angulo', 'facil'])),
          speed: between(r, 11, 19),
          gear: 2,
        },
        happened: (o) => !o.spun && o.waves >= 3,
      };
    },
  },
  {
    rule: 'R15',
    make: (r) => {
      const at = between(r, 0.2, 0.5);
      const pull = between(r, 1, 1.8);
      return {
        seconds: 5,
        keys: (t) => ({
          steer: 1,
          handbrake: t > at && t < at + pull ? 1 : 0,
          throttle: t > at + pull + 0.1 ? 0.9 : 0,
        }),
        options: { assist: helped(r), speed: between(r, 11, 20), gear: pick(r, [2, 3]), weather: weather(r) },
        happened: (o) => !o.spun,
      };
    },
  },
  {
    rule: 'R16',
    make: (r) => {
      const at = between(r, 0.3, 0.8);
      const pull = between(r, 0.25, 0.6);
      const gap = between(r, 0.1, 0.4);
      return {
        seconds: 5,
        keys: (t) => ({
          steer: t > at + pull + gap && t < at + pull + gap + 0.8 ? 1 : 0,
          handbrake: t > at && t < at + pull ? 1 : 0,
          throttle: t > at + pull ? 0.6 : 0,
        }),
        options: { assist: helped(r), speed: between(r, 9, 19), gear: 2, weather: weather(r) },
        happened: never,
      };
    },
  },
  {
    // Troca de lado com o pé no fundo desde antes do meio
    rule: 'R17',
    make: (r) => {
      const at = between(r, 18, 34);
      const pull = between(r, 0.3, 0.5);
      let past = false;
      return {
        seconds: 6,
        keys: (t, _, now) => {
          if (now > at) past = true;
          return { ...entry(t, pull), steer: past ? -1 : 1 };
        },
        options: {
          assist: simulacao,
          setup: { powerCv: between(r, 270, 400) },
          speed: between(r, 11, 19),
          gear: 2,
        },
        happened: (o) => o.other > 60,
      };
    },
  },
  {
    // Troca de lado esperando demais para acelerar
    rule: 'R18',
    make: (r) => {
      const at = between(r, 1.8, 2.8);
      const pull = between(r, 0.35, 0.5);
      const idle = between(r, 1, 1.5);
      return {
        seconds: 8,
        keys: (t, seen) =>
          t < at
            ? { ...entry(t, pull), steer: seen > 36 ? 0 : 1 }
            : { steer: -1, throttle: t < at + idle ? 0 : 1 },
        options: { assist: helped(r), speed: between(r, 15, 21), gear: 2 },
        happened: (o) => !o.spun && o.swap > 1.8,
      };
    },
  },
  {
    rule: 'R19',
    make: (r) => {
      const at = between(r, 0.6, 1.1);
      const hold = between(r, 0.12, 0.35);
      const gas = between(r, 0.3, 0.5);
      return {
        seconds: 4,
        keys: (t) => ({
          steer: t > 0.3 ? 1 : 0,
          clutch: t > at && t < at + hold ? 1 : 0,
          throttle: t > at - 0.1 && t < at + hold + 0.1 ? 0 : gas,
        }),
        options: { assist: helped(r), speed: between(r, 9, 16), gear: 2, weather: 'seco' },
        happened: never,
      };
    },
  },
  {
    rule: 'R22',
    make: (r) => {
      const gas = between(r, 0.75, 1);
      const hold = between(r, 1.5, 3);
      return {
        seconds: 4,
        keys: (t) => ({ steer: t < hold ? 0.65 : 0, throttle: t < hold ? gas : 0 }),
        options: {
          assist: pick(r, [intermediario, simulacao]),
          setup: { diff: 'open' },
          speed: between(r, 4, 9),
          gear: 1,
        },
        happened: (o) => !o.spun,
      };
    },
  },
];

const PRESETS: SetupPresetId[] = ['equilibrado', 'facil', 'angulo', 'velocidade'];

/** Pilotos que fazem certo: entram, seguram o ângulo pedido com atraso de reação e saem devagar. */
export function steady(r: Random, wet: boolean): { driver: DemoDriver; options: DriveOptions; lag: number } {
  const lag = between(r, 0.08, wet ? 0.2 : 0.25);
  const side = r() < 0.5 ? 1 : -1;
  const target = between(r, 27, 37);
  const hold = between(r, 7, 12);
  const seen: number[] = [];
  let phase = 0;
  let mark = 0;
  let beat = 0;
  const go = between(r, 13, 16);
  const pull = between(r, 0.3, 0.4);
  const keys: Keys = {};
  return {
    lag,
    options: {
      assist: iniciante,
      setup: preset(wet ? pick(r, ['molhado', 'equilibrado']) : pick(r, PRESETS)),
      weather: wet ? 'molhado' : 'seco',
    },
    driver: {
      control(car, out) {
        seen.push(radToDeg(car.driftAngle) * side);
        const k = seen.length - 1;
        const at = (back: number): number => seen[Math.max(0, k - Math.round(back * 240))];
        const t = k / 240;
        if (k >= beat) {
          beat += 24;
          const now = at(lag);
          Object.assign(keys, { throttle: 0, steer: 0, handbrake: 0 });
          if (phase === 0) {
            keys.throttle = 1;
            if (car.speed > go) {
              phase = 1;
              mark = t;
            }
          } else if (phase === 1) {
            keys.steer = side;
            keys.handbrake = t - mark < pull ? 1 : 0;
            keys.throttle = t - mark > pull - 0.05 ? 1 : 0;
            if (now > 8) {
              phase = 2;
              mark = t;
            }
          } else if (t - mark < hold) {
            const guess = now + ((now - at(lag + 0.1)) / 0.1) * 0.25;
            keys.steer = guess < target - 3 ? side : guess > target + 4 ? -side : 0;
            keys.throttle = guess < target + 15 ? 1 : 0;
          }
        }
        Object.assign(out, { brake: 0, clutch: 0, shift: 0 }, keys);
        return t < 30 && !(phase === 2 && t - mark > hold + 1.5);
      },
    },
  };
}

/** Roda um caso novo. Devolve a gravação e o que aconteceu de verdade, medido fora do treinador. */
export function runUnseen(u: Unseen, r: Random): { rig: Rig; happened: boolean; outcome: Outcome } {
  const { seconds, keys, options, happened } = u.make(r);
  const side = r() < 0.5 ? 1 : -1;
  const lag = Math.round(between(r, 0.1, 0.28) * 240);
  const seen: number[] = [];
  const o: Outcome = { spun: false, max: 0, other: 0, died: false, waves: 0, way: 0, swap: 0 };
  let held = 0;
  let left = -1;
  let peak = 0;
  let trend = 1;
  const rig = drive(
    {
      control(car, out) {
        const a = radToDeg(car.driftAngle) * side;
        seen.push(a);
        const k = keys(car.time, seen[Math.max(0, seen.length - 1 - lag)], a, car);
        Object.assign(out, { throttle: 0, brake: 0, handbrake: 0, clutch: 0, shift: 0 }, k);
        out.steer = (k.steer ?? 0) * side;
        return car.time < seconds;
      },
    },
    options,
    ({ car }) => {
      const a = radToDeg(car.driftAngle) * side;
      if (Math.abs(a) > 95 && !o.spun) {
        o.spun = true;
        o.way = Math.sign(a);
      }
      if (Math.abs(a) < 95) {
        o.max = Math.max(o.max, a);
        o.other = Math.max(o.other, -a);
      }
      if (Math.abs(a) > 15) held++;
      else if (Math.abs(a) < 8) {
        if (held > 30 && !o.spun) o.died = true;
        held = 0;
      }
      if ((a - peak) * trend > 0) peak = a;
      else if (Math.abs(a - peak) > 12 && a > -5) {
        o.waves++;
        trend = -trend;
        peak = a;
      }
      if (a > 15) left = car.time;
      else if (a < -15 && left >= 0) {
        o.swap = Math.max(o.swap, car.time - left);
        left = -1;
      }
    },
  );
  return { rig, happened: happened(o), outcome: o };
}
