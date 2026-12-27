import {
  ASSIST_PRESETS,
  clamp,
  createSnapshot,
  CV_TO_W,
  degToRad,
  GRAVITY,
  neutralControls,
  neutralInput,
  radToDeg,
  type CarSnapshot,
  type DriverInput,
  type SetupParams,
  type Weather,
} from '../../src/contracts';
import { CAR, DriverAssist, DT, type Simulation } from '../../src/sim';
import { Car, GROUP_WORLD } from '../../src/sim/car';
import { flat, makeSim, RAPIER, setupWith } from './drive';

/**
 * Manobras T1 a T11 de docs/discovery/setup-and-teaching.md, seção 1.3. Nenhuma assistência: os pilotos daqui
 * têm ganhos fixos e mandam o esterço em ângulo de roda, para o batente não mudar a entrada.
 * `scale` muda um pouco a velocidade inicial e serve para medir o ruído.
 */
export interface Try {
  p?: Partial<SetupParams>;
  scale?: number;
  weather?: Weather;
}
interface Stage {
  sim: Simulation;
  s: CarSnapshot;
  input: DriverInput;
  /** Ângulo de roda (rad) → fração do batente. */
  steer(rad: number): void;
  step(): void;
}
function stage(t: Try, speed: number, gear: number): Stage {
  const setup = setupWith(t.p);
  const sim = makeSim(setup, speed * (t.scale ?? 1), gear, undefined, t.weather);
  const s = createSnapshot();
  const input = { ...neutralInput(), gear };
  const lock = degToRad(setup.steerLockDeg);
  sim.read(s);
  return {
    sim,
    s,
    input,
    steer: (rad) => (input.steer = clamp(rad / lock, -1, 1)),
    step: () => {
      sim.step(input);
      sim.read(s);
    },
  };
}
const axle = (s: CarSnapshot, i: 0 | 2, get: (w: CarSnapshot['wheels'][number]) => number): number =>
  (get(s.wheels[i]) + get(s.wheels[i + 1])) / 2;
const total = (s: CarSnapshot): number => s.wheels.reduce((a, w) => a + w.load, 0);
/** Carga que passou do lado esquerdo para o direito (fração do peso). */
const transfer = (s: CarSnapshot): number => {
  const [a, b, c, d] = s.wheels;
  return (b.load + d.load - a.load - c.load) / 2 / total(s);
};
/** Rolagem do carro para a direita (graus). */
const rollDeg = (s: CarSnapshot): number =>
  radToDeg(Math.asin(2 * (s.rotation.x * s.rotation.y + s.rotation.w * s.rotation.z)));

export interface CircleResult {
  /** Deriva da frente menos deriva da traseira a 0,8 g (graus): maior = mais subesterço. */
  understeer: number;
  /** Transferência lateral por g, em fração do peso. */
  transferPerG: number;
  /** Maior aceleração lateral sustentada (g). */
  maxG: number;
  first: 'frente' | 'traseira' | 'nenhuma';
}
/** T1: raio de 30 m, velocidade subindo devagar até um eixo passar do pico. */
export function circle(t: Try = {}, refG = 0.8): CircleResult {
  const { s, input, steer, step, sim } = stage(t, t.weather === 'molhado' ? 8 : 12, 2);
  const R = 30;
  const zf = CAR.wheelbase;
  let v = s.speed;
  let ki = 0;
  let kv = 0.2;
  let n = 0;
  let under = 0;
  let shift = 0;
  const out: CircleResult = { understeer: NaN, transferPerG: NaN, maxG: 0, first: 'nenhuma' };
  for (let i = 0; i < 240 * 60; i++) {
    if (i > 480) v += 0.2 * DT;
    const e = v / R - s.yawRate;
    ki = clamp(ki + e * 1.2 * DT, -0.5, 0.5);
    steer(zf / R + ki + 0.25 * e);
    kv = clamp(kv + (v - s.speed) * 0.3 * DT, 0, 1);
    input.throttle = clamp(kv + (v - s.speed) * 0.6, 0, 1);
    step();
    if (i < 480) continue;
    const g = (s.speed * s.yawRate) / GRAVITY;
    out.maxG = Math.max(out.maxG, g);
    if (Math.abs(g - refG) < 0.02) {
      n++;
      under += axle(s, 0, (w) => w.slipAngle) - axle(s, 2, (w) => w.slipAngle);
      shift += transfer(s) / g;
    }
    const front = Math.min(s.wheels[0].peakUse, s.wheels[1].peakUse);
    const rear = Math.min(s.wheels[2].peakUse, s.wheels[3].peakUse);
    if (front > 1 || rear > 1) {
      out.first = front > rear ? 'frente' : 'traseira';
      break;
    }
  }
  sim.dispose();
  if (n > 0) {
    out.understeer = radToDeg(under / n);
    out.transferPerG = shift / n;
  }
  return out;
}

export interface StepResult {
  yaw90: number;
  roll90: number;
  transfer90: number;
  finalTransfer: number;
  finalYaw: number;
  yaw100ms: number;
  /** Atraso da rolagem em relação à aceleração lateral (s) e rolagem final por g (graus). */
  rollLag: number;
  rollPerG: number;
  /** Maior carga em uma roda depois do degrau (N). */
  peakLoad: number;
}
/** T2: 60 km/h, 8° na roda em 0,1 s. Tempos até 90% do valor final. */
export function stepSteer(t: Try = {}, deg = 8): StepResult {
  const { s, input, steer, step, sim } = stage(t, 60 / 3.6, 3);
  input.throttle = 0.25;
  for (let i = 0; i < 120; i++) step();
  const yaw: number[] = [];
  const roll: number[] = [];
  const load: number[] = [];
  const side: number[] = [];
  let peakLoad = 0;
  const n = 240 * 3;
  for (let i = 0; i < n; i++) {
    steer(degToRad(deg) * Math.min(1, i / 24));
    step();
    yaw.push(s.yawRate);
    roll.push(rollDeg(s));
    load.push(transfer(s));
    side.push(s.wheels.reduce((a, w) => a + w.fy, 0) / total(s));
    peakLoad = Math.max(peakLoad, s.wheels[1].load);
  }
  sim.dispose();
  const end = (v: number[]): number => v.slice(-120).reduce((a, b) => a + b, 0) / 120;
  // Instante interpolado em que passa de 90% do valor final
  const t90 = (v: number[]): number => {
    const k = 0.9 * end(v);
    const i = v.findIndex((x) => Math.abs(x) >= Math.abs(k));
    return i < 1 ? 0 : (i - 1 + (k - v[i - 1]) / (v[i] - v[i - 1])) * DT;
  };
  return {
    yaw90: t90(yaw),
    roll90: t90(roll),
    transfer90: t90(load),
    finalTransfer: end(load),
    finalYaw: end(yaw),
    yaw100ms: yaw[24],
    rollLag: t90(roll) - t90(side),
    rollPerG: end(roll) / end(side),
    peakLoad,
  };
}

/** Ganhos fixos, escolhidos por varredura com 7 ajustes diferentes. */
const GAIN = {
  throttle: 0.75,
  power: 0.7,
  radius: 0.5,
  radiusSum: 0.1,
  angle: 2,
  angleSum: 0.15,
  rate: 0.25,
};
/** Piloto do drift em círculo: o esterço segura o ângulo, o acelerador segura o raio. */
class DriftPilot {
  private rate = 0;
  private last = 0;
  private angleSum = 0;
  private throttle = GAIN.throttle;
  private course = 0;
  private turn = 0;
  radius = 0;
  constructor(
    private readonly st: Stage,
    private readonly frontWeight: number,
    readonly target: number,
    private readonly R: number,
  ) {}
  drive(): void {
    const { s, input, steer } = this.st;
    const a = s.driftAngle;
    this.rate += ((a - this.last) / DT - this.rate) * (DT / 0.04);
    this.last = a;
    const course = Math.atan2(s.velocity.x, s.velocity.z);
    let d = course - this.course;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    this.course = course;
    this.turn += (d / DT - this.turn) * (DT / 0.15);
    this.radius = s.speed / Math.max(0.05, this.turn);
    const e = this.target - a;
    this.angleSum = clamp(this.angleSum + e * GAIN.angleSum * DT, -0.1, 0.1);
    const ask = clamp(GAIN.angle * e, -0.5, 0.5);
    // Desvio limitado ao pico do pneu: além dele a frente só perde força
    const max = degToRad(10);
    const offset = degToRad(4.5) + this.angleSum + GAIN.rate * (ask - this.rate);
    steer(freeAngle(s, this.frontWeight) + clamp(offset, -max, max));
    const er = clamp((this.R - this.radius) / this.R, -0.5, 0.5);
    this.throttle = clamp(this.throttle + er * GAIN.radiusSum * DT, 0, 1);
    input.throttle = clamp(this.throttle + GAIN.radius * er + GAIN.power * e, 0, 1);
  }
}
/** Direção em que a frente do carro se move, medida a partir do nariz (rad). */
const freeAngle = (s: CarSnapshot, frontWeight: number): number =>
  Math.atan2(
    -s.speed * Math.sin(s.driftAngle) + CAR.wheelbase * (1 - frontWeight) * s.yawRate,
    s.forwardSpeed,
  );

/** Entra no drift com freio de mão e deixa o piloto segurar por `seconds`. */
function drifting(t: Try, R: number, deg: number, seconds: number): { st: Stage; pilot: DriftPilot } {
  const st = stage(t, Math.sqrt((t.weather === 'molhado' ? 5.5 : 9.5) * R), 2);
  const { input, s, steer, step } = st;
  for (let i = 0; i < 240 && radToDeg(s.driftAngle) < deg * 0.8; i++) {
    const pull = i < 90;
    steer(degToRad(18));
    input.handbrake = input.clutch = pull ? 1 : 0;
    input.throttle = pull ? 0 : 0.9;
    step();
  }
  input.handbrake = input.clutch = 0;
  const pilot = new DriftPilot(st, setupWith(t.p).frontWeight, degToRad(deg), R);
  for (let i = 0; i < 240 * seconds; i++) {
    pilot.drive();
    step();
  }
  return { st, pilot };
}

export interface DriftResult {
  /** Ficou a menos de 6° do alvo durante toda a medição. */
  held: boolean;
  angle: number;
  speed: number;
  radius: number;
  powerCv: number;
  throttle: number;
  counterSteer: number;
  rpm: number;
  /** Aderência lateral que o camber deixa na roda dianteira carregada (1 = ideal). */
  camberFactor: number;
}
/** T4: drift de `deg` em raio `R`; médias de 6 s depois de 10 s de acomodação. */
export function driftCircle(t: Try = {}, R = 20, deg = 30): DriftResult {
  const { st, pilot } = drifting(t, R, deg, 10);
  const { s, step, sim } = st;
  const n = 240 * 6;
  const o: DriftResult = {
    held: true,
    angle: 0,
    speed: 0,
    radius: 0,
    powerCv: 0,
    throttle: 0,
    counterSteer: 0,
    rpm: 0,
    camberFactor: 0,
  };
  for (let i = 0; i < n; i++) {
    pilot.drive();
    step();
    const a = radToDeg(s.driftAngle);
    if (Math.abs(a - deg) > 6) o.held = false;
    o.angle += a / n;
    o.speed += (s.speed * 3.6) / n;
    o.radius += pilot.radius / n;
    o.powerCv += s.wheelPower / CV_TO_W / n;
    o.throttle += s.input.throttle / n;
    o.counterSteer -= radToDeg(axle(s, 0, (w) => w.steer)) / n;
    o.rpm += s.rpm / n;
    o.camberFactor += s.wheels[1].camberFactor / n;
  }
  sim.dispose();
  return o;
}

export interface LiftResult {
  /** Maior giro (rad/s) e ângulo (graus) depois do alívio; `endAngle`, 1,5 s depois. */
  peakYaw: number;
  peakAngle: number;
  endAngle: number;
}
/** T7: drift estável, acelerador vai a 0 em 0,2 s com o volante parado. */
export function liftOff(t: Try = {}): LiftResult {
  const { s, step, sim, input } = drifting(t, 20, 30, 12).st;
  const from = input.throttle;
  let peakYaw = 0;
  let peakAngle = 0;
  for (let i = 0; i < 360; i++) {
    input.throttle = from * Math.max(0, 1 - i / 48);
    step();
    peakYaw = Math.max(peakYaw, s.yawRate);
    peakAngle = Math.max(peakAngle, radToDeg(s.driftAngle));
  }
  sim.dispose();
  return { peakYaw, peakAngle, endAngle: radToDeg(s.driftAngle) };
}

/** T8: 50 km/h, 10° na roda, alavanca por 0,6 s. Ângulo no fim (graus). */
export function handbrakeTurn(t: Try = {}): { angle: number; speed: number } {
  const { s, step, sim, input, steer } = stage(t, 50 / 3.6, 2);
  for (let i = 0; i < 48; i++) {
    steer(degToRad(10) * Math.min(1, i / 24));
    step();
  }
  input.handbrake = input.clutch = 1;
  for (let i = 0; i < 144; i++) step();
  sim.dispose();
  return { angle: radToDeg(s.driftAngle), speed: s.speed * 3.6 };
}

/** T9: em drift de 25°, solta a direção com as rodas retas. Tempo até alinharem com o movimento, ±2° (s). */
export function freeSteer(t: Try = {}): number {
  const { st } = drifting(t, 20, 25, 10);
  const { s, sim } = st;
  const setup = setupWith(t.p);
  const help = new DriverAssist();
  help.reset(2);
  const raw = { ...neutralControls(), throttle: st.input.throttle };
  let before = 0;
  for (let i = 0; i < 240; i++) {
    sim.step(help.update(raw, s, setup, ASSIST_PRESETS.simulacao, DT));
    sim.read(s);
    const e = radToDeg(axle(s, 0, (w) => w.steer) - freeAngle(s, setup.frontWeight));
    if (e < 2) {
      sim.dispose();
      return (i + (before - 2) / (before - e)) * DT;
    }
    before = e;
  }
  sim.dispose();
  return NaN;
}

/** T5: de 3 a 60 km/h com acelerador todo em 1ª (s). */
export function launch(t: Try = {}): number {
  const { s, step, sim, input } = stage(t, 3 / 3.6, 1);
  input.throttle = 1;
  const goal = 60 / 3.6;
  let before = 0;
  for (let i = 0; i < 240 * 15; i++) {
    step();
    if (s.speed >= goal) {
      sim.dispose();
      return (i + (goal - before) / (s.speed - before)) * DT;
    }
    before = s.speed;
  }
  sim.dispose();
  return NaN;
}

/** T12: 1 s sem acelerar em 3ª a 70 km/h e, então, pé embaixo. Velocidade ganha em 1 s (km/h). */
export function punch(t: Try = {}): number {
  const { s, step, sim, input } = stage(t, 70 / 3.6, 3);
  for (let i = 0; i < 240; i++) step();
  const from = s.speed;
  input.throttle = 1;
  for (let i = 0; i < 240; i++) step();
  sim.dispose();
  return (s.speed - from) * 3.6;
}

/** Marcha engatada e acelerador parcial, sem patinar: giro e força nas rodas de trás em uma velocidade. */
export function inGear(t: Try, gear: number, kmh: number, throttle = 0.4): { rpm: number; force: number } {
  const { s, step, sim, input } = stage(t, kmh / 3.6, gear);
  input.throttle = throttle;
  let force = 0;
  let rpm = 0;
  for (let i = 0; i < 120; i++) {
    step();
    if (i < 60) continue;
    force += (s.wheels[2].fx + s.wheels[3].fx) / 60;
    rpm += s.rpm / 60;
  }
  sim.dispose();
  return { rpm, force };
}

export interface BrakeResult {
  /** Pedal em que as duas rodas do eixo passam do pico; 1,01 = nunca. */
  front: number;
  rear: number;
  /** Uso do pneu da frente menos o de trás com 40% do pedal (1 = pico). */
  frontLead: number;
}
/** T11: 80 km/h, freio subindo de 0 a 100% em 3 s. */
export function brakeRamp(t: Try = {}): BrakeResult {
  const { s, step, sim, input } = stage(t, 80 / 3.6, 4);
  input.clutch = 1;
  const out: BrakeResult = { front: 1.01, rear: 1.01, frontLead: 0 };
  for (let i = 0; i < 720 && s.speed > 3; i++) {
    input.brake = i / 720;
    step();
    if (out.front > 1 && s.wheels[0].sliding && s.wheels[1].sliding) out.front = input.brake;
    if (out.rear > 1 && s.wheels[2].sliding && s.wheels[3].sliding) out.rear = input.brake;
    if (i === 288) out.frontLead = axle(s, 0, (w) => w.peakUse) - axle(s, 2, (w) => w.peakUse);
  }
  sim.dispose();
  return out;
}

/** O piloto empurra o carro de 30° até `deg`, com o volante para dentro, e tenta voltar. Raio de 15 m. */
function comesBack(t: Try, deg: number): boolean {
  const { st, pilot } = drifting(t, 15, 30, 10);
  const { s, step, sim, input, steer } = st;
  for (let i = 0; i < 480 && radToDeg(s.driftAngle) < deg; i++) {
    steer(degToRad(10));
    input.throttle = 0.7;
    step();
  }
  let ok = false;
  for (let i = 0; i < 240 * 4; i++) {
    pilot.drive();
    step();
    const a = radToDeg(s.driftAngle);
    if (Math.abs(a) > 100) break;
    ok = Math.abs(a - 30) < 8;
  }
  sim.dispose();
  return ok;
}
/**
 * Maior ângulo (graus, resolução de 0,5°) até o qual o piloto sempre volta. Sobe de 3 em 3 graus: acima do limite
 * há ângulos isolados em que o carro volta por sorte, e uma busca só por metades pode cair em um deles.
 */
export function recoverable(t: Try = {}): number {
  let lo = 32;
  while (lo < 80 && comesBack(t, lo + 3)) lo += 3;
  let hi = lo + 3;
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    if (comesBack(t, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Tempo até o pico da rolagem depois de um empurrão lateral na carroceria, com o carro parado (s). */
export function rollKick(t: Try = {}): number {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = DT;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(50, 5, 50).setTranslation(0, -5, 0).setCollisionGroups(GROUP_WORLD),
  );
  const car = new Car(RAPIER, world, setupWith(t.p), flat.spawn);
  world.step();
  car.place(flat.spawn, 0);
  car.body.setAngvel({ x: 0, y: 0, z: 0.5 * (t.scale ?? 1) }, true);
  const s = createSnapshot();
  const input = neutralInput();
  let before = 0;
  for (let i = 0; i < 240; i++) {
    car.step(input);
    world.step();
    car.read(s);
    const rate = car.body.angvel().z;
    if (rate <= 0) {
      world.free();
      return (i + before / (before - rate)) * DT;
    }
    before = rate;
  }
  world.free();
  return NaN;
}

/** Alívio em curva com aderência: raio de 30 m a 0,76 g, volante parado, acelerador a 0 em 0,2 s. */
export function liftInCorner(t: Try = {}, v = 15): { peakYaw: number; peakAngle: number; rise: number } {
  const { s, step, sim, input, steer } = stage(t, v, 2);
  let ki = 0;
  let kv = 0.3;
  for (let i = 0; i < 240 * 8; i++) {
    const e = v / 30 - s.yawRate;
    ki = clamp(ki + e * 1.2 * DT, -0.5, 0.5);
    steer(CAR.wheelbase / 30 + ki + 0.25 * e);
    kv = clamp(kv + (v - s.speed) * 0.3 * DT, 0, 1);
    input.throttle = clamp(kv + (v - s.speed) * 0.6, 0, 1);
    step();
  }
  const from = input.throttle;
  const yaw = s.yawRate;
  let peakYaw = 0;
  let peakAngle = -90;
  for (let i = 0; i < 240; i++) {
    input.throttle = from * Math.max(0, 1 - i / 48);
    step();
    peakYaw = Math.max(peakYaw, s.yawRate);
    peakAngle = Math.max(peakAngle, radToDeg(s.driftAngle));
  }
  sim.dispose();
  return { peakYaw, peakAngle, rise: peakYaw / yaw };
}

/** Reta a 40 km/h, desembreado: velocidade perdida em 4 s (km/h). */
export function coast(t: Try = {}): number {
  const { s, step, sim, input } = stage(t, 40 / 3.6, 2);
  input.clutch = 1;
  const from = s.speed;
  for (let i = 0; i < 960; i++) step();
  sim.dispose();
  return (from - s.speed) * 3.6;
}

/** T3: curva leve em 2ª a 32 km/h, acelerador de 0 a 100% em 4 s. Acelerador em que a traseira escorrega (1,01 = nunca). */
export function throttleToSlide(t: Try = {}): number {
  const { s, step, sim, input, steer } = stage(t, 9, 2);
  steer(degToRad(10));
  let at = 1.01;
  for (let i = 0; i < 960; i++) {
    input.throttle = i / 960;
    step();
    if (i > 60 && s.wheels[2].sliding && s.wheels[3].sliding) {
      at = input.throttle;
      break;
    }
  }
  sim.dispose();
  return at;
}

/** T10: diferença de ângulo entre as rodas dianteiras com 25° no volante (graus). */
export function wheelAngleGap(t: Try = {}): number {
  const { s, step, sim, steer } = stage(t, 2, 1);
  steer(degToRad(25));
  step();
  sim.dispose();
  return radToDeg(s.wheels[0].steer - s.wheels[1].steer);
}
