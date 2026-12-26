import {
  clamp,
  createAssistReport,
  degToRad,
  neutralInput,
  type AssistConfig,
  type AssistReport,
  type CarSnapshot,
  type DriverInput,
  type RawControls,
  type SetupParams,
} from '../contracts';
import { alignGain, CAR, gearRatio } from './spec';

/** Ganhos escolhidos por varredura com o piloto de teclado (docs/DECISIONS.md, 006 e 008). */
const TUNE = {
  /** Variação do ângulo de drift pedida por uma tecla (rad/s). */
  askRate: degToRad(18),
  /** No começo do drift a resposta é mais rápida e cai até o valor normal em `entryUntil` (rad/s, rad). */
  askRateEntry: degToRad(40),
  entryUntil: degToRad(24),
  /**
   * Tecla contrária ao drift: um toque corrige com o valor normal; segurar por `backFull` segundos
   * chega a este valor, para a troca de lado ser rápida (rad/s).
   */
  askRateBack: degToRad(60),
  rateGain: 0.2,
  /** Desvio da direção em relação ao alinhamento livre que segura um drift (rad). */
  holdOffset: degToRad(4.5),
  maxOffset: degToRad(10),
  maxOffsetBack: degToRad(22),
  backStart: 0.15,
  backFull: 0.5,
  /** Desvio máximo quando o jogador esterça sem a ajuda (rad). */
  freeOffset: degToRad(14),
  /** A ajuda entra por completo a partir deste ângulo (rad). */
  driftOn: degToRad(8),
  steerRate: 7,
  throttleUp: 5,
  throttleDown: 8,
  spinCurve: 1.7,
  donutSpin: 7,
  limitAngle: degToRad(48),
  /** Depois de subir a marcha, espera este tempo para reduzir, se o freio não estiver apertado (s). */
  downAfterUp: 1.5,
  /** Roda traseira correndo tanto além do carro está patinando: não reduz (m/s). */
  spinning: 3,
};

/**
 * Transforma o que o jogador pede no comando do carro. Cada ajuda é ligada ou desligada por inteiro,
 * e `report` diz quanto ela está mudando o comando.
 */
export class DriverAssist {
  readonly out: DriverInput = neutralInput();
  readonly report: AssistReport = createAssistReport();
  private steer = 0;
  private throttle = 0;
  private brake = 0;
  private cap = 1;
  private absCut = 0;
  private angleRate = 0;
  private lastAngle = 0;
  private gear = 1;
  private shiftHold = 0;
  private sinceUp = Infinity;
  private backHeld = 0;

  reset(gear = 1): void {
    this.steer =
      this.throttle =
      this.brake =
      this.absCut =
      this.angleRate =
      this.lastAngle =
      this.shiftHold =
        0;
    this.cap = 1;
    this.gear = gear;
  }

  update(raw: RawControls, car: CarSnapshot, setup: SetupParams, cfg: AssistConfig, dt: number): DriverInput {
    const { out, report } = this;
    const a = car.driftAngle;
    const vx = car.forwardSpeed;
    this.angleRate += ((a - this.lastAngle) / dt - this.angleRate) * Math.min(1, dt / 0.06);
    this.lastAngle = a;

    let throttle = clamp(raw.throttle, 0, 1);
    let brake = clamp(raw.brake, 0, 1);
    this.shiftHold = Math.max(0, this.shiftHold - dt);
    this.sinceUp += dt;
    if (cfg.autoGear) {
      // Pela velocidade total: atravessado ou de costas, o carro ainda anda, e a tecla de freio tem de frear
      const stopped = car.speed < 1.2 && vx < 0.6;
      if (this.gear > 0 && brake > 0.1 && throttle < 0.1 && stopped) this.gear = -1;
      else if (this.gear < 0 && throttle > 0.1 && brake < 0.1 && vx > -0.6) this.gear = 1;
      // Em ré, a tecla de freio acelera e a de acelerar freia
      if (this.gear < 0) [throttle, brake] = [brake, throttle];
      else this.autoShift(car, setup, brake);
    }
    if (raw.shift !== 0) this.manualShift(raw.shift, vx);

    out.steer = this.steering(raw, car, setup, cfg, dt);

    // Controle de giro: limita quanto as rodas traseiras correm além do carro
    let limit = 1;
    if (cfg.spinControl && vx > -0.5 && this.gear > 0) {
      const surface = ((car.wheels[2].omega + car.wheels[3].omega) / 2) * CAR.wheelRadius;
      const donut = Math.abs(raw.steer) > 0.3 && vx < 9 ? TUNE.donutSpin : 1.5;
      const allowed = Math.max(donut, (0.1 + TUNE.spinCurve * a * a) * vx);
      const over = surface - vx - allowed;
      this.cap = clamp(this.cap - over * 2.2 * dt, 0.12, 1);
      limit = clamp(this.cap - over * 0.12, 0, 1);
    } else this.cap = 1;
    if (cfg.angleLimit) {
      const ahead = Math.abs(a) + Math.max(0, this.angleRate * Math.sign(a)) * 0.2;
      limit *= clamp(1 - (ahead - TUNE.limitAngle) / degToRad(12), 0.15, 1);
    }
    const want = Math.min(throttle, limit);
    report.throttleCut = throttle - want;
    this.throttle = cfg.smoothing
      ? approach(this.throttle, want, (want > this.throttle ? TUNE.throttleUp : TUNE.throttleDown) * dt)
      : want;
    out.throttle = this.throttle;

    this.brake = cfg.smoothing ? approach(this.brake, brake, 7 * dt) : brake;
    if (cfg.abs && Math.abs(vx) > 2 && this.brake > 0) {
      let worst = 0;
      for (const w of car.wheels) worst = Math.max(worst, -w.slipRatio * Math.sign(vx));
      this.absCut = clamp(this.absCut + (worst - 0.16) * 30 * dt, 0, 0.95);
    } else this.absCut = approach(this.absCut, 0, 6 * dt);
    out.brake = this.brake * (1 - this.absCut);
    report.brakeCut = this.brake * this.absCut;

    out.handbrake = clamp(raw.handbrake, 0, 1);
    out.clutch = Math.max(clamp(raw.clutch, 0, 1), out.handbrake > 0.5 ? 1 : 0);
    out.gear = this.gear;
    return out;
  }

  /**
   * Volante. Sem mãos, o cáster leva as rodas para a direção em que a frente se move (simplificação).
   * Com a ajuda, a tecla pede uma variação do ângulo de drift; sem ela, desvia as rodas diretamente.
   */
  private steering(
    raw: RawControls,
    car: CarSnapshot,
    setup: SetupParams,
    cfg: AssistConfig,
    dt: number,
  ): number {
    const dir = clamp(raw.steer, -1, 1);
    const lock = degToRad(setup.steerLockDeg);
    const a = car.driftAngle;
    const vx = car.forwardSpeed;
    const zFront = CAR.wheelbase * (1 - setup.frontWeight);
    const align = vx > 3 ? Math.atan2(-car.speed * Math.sin(a) + zFront * car.yawRate, vx) : 0;
    const free = lock * clamp(1.15 - car.speed / 38, 0.32, 1);
    const direct = align * clamp((vx - 3) / 3, 0, 1) + dir * Math.min(free, vx < 5 ? free : TUNE.freeOffset);
    let target = direct;
    if (cfg.driftSteer) {
      const drift = vx > 2 ? clamp(Math.abs(a) / TUNE.driftOn, 0, 1) : 0;
      const hold = Math.sign(a) * TUNE.holdOffset * drift;
      this.backHeld = dir * a < 0 ? this.backHeld + dt : 0;
      const back = clamp((this.backHeld - TUNE.backStart) / (TUNE.backFull - TUNE.backStart), 0, 1);
      const early = clamp(1 - Math.abs(a) / TUNE.entryUntil, 0, 1);
      const base = TUNE.askRate + (TUNE.askRateEntry - TUNE.askRate) * early;
      const ask = dir * (base + (TUNE.askRateBack - base) * back);
      const max = TUNE.maxOffset + (TUNE.maxOffsetBack - TUNE.maxOffset) * back;
      const held = clamp(hold + TUNE.rateGain * (ask - this.angleRate), -max, max);
      // Com aderência: esterço suficiente para usar o pneu, sem passar muito do pico
      const useful = (2.6 * CAR.wheelbase * 9) / (car.speed * car.speed + 1);
      const grip = dir * Math.min(free, clamp(useful, degToRad(6), free));
      target = (align + held) * drift + grip * (1 - drift);
    }
    target = clamp(target / lock, -1, 1);
    this.report.steer = Math.abs(target * lock - clamp(direct, -lock, lock));
    // Quanto menos o jogador segura o volante, mais a rapidez depende do cáster
    const loose = 1 + (alignGain(setup.casterDeg) - 1) * (1 - Math.abs(dir));
    this.steer = approach(this.steer, target, (cfg.smoothing ? TUNE.steerRate : 20) * loose * dt);
    return this.steer;
  }

  /** Troca pela velocidade do carro, não pelo giro do motor, para não trocar com as rodas patinando. */
  private autoShift(car: CarSnapshot, setup: SetupParams, brake: number): void {
    if (this.shiftHold > 0) return;
    const drifting = Math.abs(car.driftAngle) > degToRad(10);
    const rpmIn = (g: number): number =>
      ((Math.max(0, car.forwardSpeed) / CAR.wheelRadius) * gearRatio(setup, g) * setup.finalDrive * 30) /
      Math.PI;
    const g = this.gear;
    const up = drifting ? g === 1 && car.rpm > 6700 : rpmIn(g) > 6500;
    if (g < CAR.gears.length && up) this.setGear(g + 1);
    else if (g > 1 && !drifting && rpmIn(g - 1) < (g === 2 ? 2900 : 4700)) {
      // Cruzar o limite do drift em baixa velocidade não pode desfazer a subida que acabou de acontecer
      const surface = ((car.wheels[2].omega + car.wheels[3].omega) / 2) * CAR.wheelRadius;
      const spinning = surface - car.forwardSpeed > TUNE.spinning;
      if (!spinning && (this.sinceUp > TUNE.downAfterUp || brake > 0.1)) this.setGear(g - 1);
    }
  }

  private manualShift(delta: number, vx: number): void {
    const g = this.gear + Math.sign(delta);
    if (this.gear === 1 && delta < 0) {
      if (vx < 1) this.setGear(-1);
    } else if (this.gear < 0) {
      if (delta > 0 && vx > -1) this.setGear(1);
    } else this.setGear(clamp(g, 1, CAR.gears.length));
  }

  private setGear(g: number): void {
    if (g === this.gear) return;
    if (g > this.gear) this.sinceUp = 0;
    this.gear = g;
    this.shiftHold = 0.6;
  }
}

const approach = (x: number, target: number, step: number): number =>
  x < target ? Math.min(target, x + step) : Math.max(target, x - step);
