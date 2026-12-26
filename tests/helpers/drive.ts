import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  createSnapshot,
  CV_TO_W,
  neutralControls,
  radToDeg,
  type AssistConfig,
  type CarSnapshot,
  type RawControls,
  type SetupParams,
  type TrackDef,
  type Weather,
} from '../../src/contracts';
import { DriverAssist, DT, Simulation } from '../../src/sim';

export const flat: TrackDef = {
  id: 'plano',
  name: 'Plano de teste',
  spawn: { x: 0, z: 0, heading: 0 },
  solids: [],
  cones: [],
  circles: [],
};
let ready: Promise<void> | undefined;
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init());
export const setupWith = (p: Partial<SetupParams> = {}): SetupParams => ({ ...BASE_SETUP, ...p });
export const makeSim = (
  p: Partial<SetupParams> = {},
  speed = 0,
  gear = 1,
  track = flat,
  weather?: Weather,
): Simulation => new Simulation(RAPIER, track, setupWith(p), track.spawn, speed, gear, weather);
export { RAPIER };

export interface PilotOptions {
  setup?: Partial<SetupParams>;
  assist?: AssistConfig;
  /** Atraso de reação (s). */
  lag?: number;
  target?: number;
  hold?: number;
  side?: 1 | -1;
  weather?: Weather;
  trace?: boolean;
}
export interface PilotResult {
  startedIn: number | null;
  spun: boolean;
  holdSeconds: number;
  mean: number;
  min: number;
  max: number;
  /** Fração do tempo entre 20° e 45°. */
  inBand: number;
  recoveredIn: number | null;
  speed: number;
  /** Médias enquanto segura o drift: acelerador (0 a 1), potência na roda (cv) e raio da trajetória (m). */
  throttle: number;
  powerCv: number;
  radius: number;
}

/**
 * Jogador de teclado simulado: só liga e desliga teclas, decide a 10 Hz e vê o carro com atraso.
 * Entra com freio de mão, segura o drift e depois solta tudo.
 */
export function keyboardPilot(o: PilotOptions = {}): PilotResult {
  const setup = setupWith(o.setup);
  const sim = new Simulation(RAPIER, flat, setup, flat.spawn, 0, 1, o.weather);
  const help = new DriverAssist();
  const cfg = o.assist ?? ASSIST_PRESETS.iniciante;
  const side = o.side ?? 1;
  const target = o.target ?? 33;
  const s: CarSnapshot = createSnapshot();
  const keys: RawControls = neutralControls();
  const seen: { a: number; v: number; yaw: number }[] = [];
  const lag = Math.round((o.lag ?? 0.15) / DT);
  const hold: number[] = [];
  let speedSum = 0;
  let throttleSum = 0;
  let powerSum = 0;
  let turnSum = 0;
  let phase = 0;
  let mark = 0;
  const r: PilotResult = {
    startedIn: null,
    spun: false,
    holdSeconds: 0,
    mean: 0,
    min: 0,
    max: 0,
    inBand: 0,
    recoveredIn: null,
    speed: 0,
    throttle: 0,
    powerCv: 0,
    radius: 0,
  };
  sim.read(s);
  for (let i = 0; i < 240 * 40; i++) {
    const t = i * DT;
    const a = radToDeg(s.driftAngle) * side;
    seen.push({ a, v: s.speed, yaw: s.yawRate });
    keys.shift = 0;
    if (i % 24 === 0) {
      const now = seen[Math.max(0, i - lag)];
      const before = seen[Math.max(0, i - lag - 24)];
      keys.throttle = keys.brake = keys.handbrake = keys.steer = 0;
      if (phase === 0) {
        keys.throttle = 1;
        if (now.v > 14) {
          phase = 1;
          mark = t;
        }
      } else if (phase === 1) {
        keys.steer = side;
        keys.handbrake = t - mark < 0.35 ? 1 : 0;
        keys.throttle = t - mark > 0.3 ? 1 : 0;
        if (now.a > 8) {
          r.startedIn = t - mark;
          phase = 2;
          mark = t;
        } else if (t - mark > 4) break;
      } else if (phase === 2) {
        const guess = now.a + ((now.a - before.a) / 0.1) * 0.25;
        keys.steer = guess < target - 3 ? side : guess > target + 4 ? -side : 0;
        keys.throttle = guess < target + 15 ? 1 : 0;
        if (t - mark > (o.hold ?? 12)) {
          phase = 3;
          mark = t;
        }
      } else {
        if (r.recoveredIn === null && Math.abs(now.a) < 5 && Math.abs(now.yaw) < 0.15)
          r.recoveredIn = t - mark;
        if (t - mark > 4) break;
      }
    }
    if (phase === 2 && t - mark > 2) {
      hold.push(a);
      speedSum += s.speed;
      throttleSum += s.input.throttle;
      powerSum += s.wheelPower;
      turnSum += s.yawRate * side;
    }
    if (phase >= 2 && Math.abs(a) > 95) {
      r.spun = true;
      break;
    }
    sim.step(help.update(keys, s, setup, cfg, DT));
    sim.read(s);
    if (o.trace && i % 60 === 0)
      console.log(
        t.toFixed(2),
        phase,
        a.toFixed(0),
        'v',
        s.speed.toFixed(1),
        'st',
        (help.out.steer * 50).toFixed(0),
        'th',
        help.out.throttle.toFixed(2),
        'g',
        s.gear,
        s.rpm | 0,
        s.wheels.map((w) => w.slipSpeed.toFixed(1)).join(' '),
      );
  }
  sim.dispose();
  if (hold.length) {
    r.holdSeconds = hold.length * DT;
    r.mean = hold.reduce((x, y) => x + y, 0) / hold.length;
    r.min = Math.min(...hold);
    r.max = Math.max(...hold);
    r.inBand = hold.filter((x) => x >= 20 && x <= 45).length / hold.length;
    r.speed = speedSum / hold.length;
    r.throttle = throttleSum / hold.length;
    r.powerCv = powerSum / hold.length / CV_TO_W;
    r.radius = speedSum / turnSum;
  }
  return r;
}
