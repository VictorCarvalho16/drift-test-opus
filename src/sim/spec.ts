import { BASE_SETUP, clamp, degToRad, type SetupParams, type TurboSize } from '../contracts';

/** Dados fixos do carro (não ajustáveis). Os valores são hipóteses de um cupê fictício. */
export const DT = 1 / 240;
export const SUBSTEPS = 4;

export const CAR = {
  wheelbase: 2.66,
  track: 1.62,
  /** Altura do CG com a altura livre do ajuste base; ver `cgHeight()`. */
  cgHeight: 0.48,
  wheelRadius: 0.34,
  wheelInertia: 1.3,
  yawGyration: 1.25,
  pitchGyration: 1.2,
  rollGyration: 0.6,
  /** Altura do ponto de apoio da suspensão acima do CG (m). */
  mountHeight: 0.12,
  /** Curso até o batente a partir da posição estática, com a altura livre do ajuste base (m). */
  bumpTravel: 0.07,
  bumpStiffness: 250000,
  motionRatioFront: 0.95,
  motionRatioRear: 0.85,
  rollCenterFront: 0.05,
  rollCenterRear: 0.1,
  /** Parte da rolagem que a suspensão devolve em camber. */
  camberGain: 0.5,
  kpi: (11 * Math.PI) / 180,
  /** Braço de autoalinhamento que vem do pneu, somado ao do cáster (m). */
  pneumaticTrail: 0.02,
  relaxLong: 0.25,
  relaxLat: 0.4,
  rollingResistance: 0.015,
  dragArea: 0.42,
  brakeTorque: 5200,
  engineInertia: 0.16,
  idleRpm: 900,
  powerPeakRpm: 6500,
  limiterRpm: 7200,
  gears: [3.3, 1.95, 1.37, 1.05, 0.82],
  reverse: 3.2,
  clutchCapacity: 750,
  shiftTime: 0.16,
  /**
   * Bloqueio = diferença de torque entre as rodas ÷ torque que entra. LSD: rampas de 40° acelerando e 50° no
   * freio-motor, da tabela do fabricante Drexler; pré-carga (N·m) de unidades de rua. docs/PHYSICS_SPEC.md, 5.1.
   */
  lsdPreload: 50,
  lsdAccel: 0.6,
  lsdDecel: 0.42,
  /** Diferencial aberto: o atrito das engrenagens deixa a roda com apoio levar até 1,2 vez o torque da outra. */
  openDrag: 5,
  openLock: 0.09,
  halfExtents: { x: 0.86, y: 0.3, z: 2.02 },
} as const;

export interface TurboSpec {
  /** Parte do torque que o motor entrega com o turbo vazio. */
  base: number;
  /** Giro em que ele começa a encher e em que chega à pressão máxima (rpm). */
  from: number;
  full: number;
  /** Tempo de enchimento a partir de `full` e de esvaziamento (constantes de tempo, s). */
  fill: number;
  drain: number;
}
/**
 * Por tamanho; os números são hipóteses. No original, `base` 1 deixa a força imediata: é a condução que o dono
 * aprovou, e a pressão só alimenta o som. A potência do ajuste é a máxima, com o turbo cheio: trocar o turbo muda
 * quando a força chega, não quanto ela chega a ser.
 */
export const TURBOS: Record<TurboSize, TurboSpec> = {
  0: { base: 1, from: 1800, full: 4400, fill: 0.45, drain: 0.22 },
  1: { base: 0.7, from: 1500, full: 3000, fill: 0.3, drain: 0.25 },
  2: { base: 0.5, from: 1800, full: 3800, fill: 0.6, drain: 0.3 },
};
/** Pedal que já pede a pressão máxima: dali para cima, a válvula de alívio segura. */
const FULL_PEDAL = 0.7;
/** Pressão (0 a 1) para onde o turbo vai neste giro e com este pedal. */
export function boostTarget(t: TurboSpec, rpm: number, throttle: number): number {
  return clamp((rpm - t.from) / (t.full - t.from), 0, 1) * clamp(throttle / FULL_PEDAL, 0, 1);
}

/** Quanto a carroceria está acima (+) ou abaixo (−) da altura do ajuste base (m). */
export const rideOffset = (setup: SetupParams): number =>
  (setup.rideHeightMm - BASE_SETUP.rideHeightMm) / 1000;
/** Altura do CG com o carro parado (m): sobe e desce junto com a altura livre. */
export const cgHeight = (setup: SetupParams): number => CAR.cgHeight + rideOffset(setup);

const GEAR_IDS = ['gear1', 'gear2', 'gear3', 'gear4', 'gear5'] as const;
/** Relação de uma marcha à frente (1 a 5), sem o diferencial. */
export function gearRatio(setup: SetupParams, gear: number): number {
  const i = clamp(gear, 1, GEAR_IDS.length) - 1;
  return CAR.gears[i] * setup[GEAR_IDS[i]];
}

const trail = (casterDeg: number): number =>
  CAR.wheelRadius * Math.tan(degToRad(casterDeg)) + CAR.pneumaticTrail;
const BASE_TRAIL = trail(BASE_SETUP.casterDeg);
/** Rapidez do autoalinhamento em relação ao ajuste base: proporcional ao braço de alavanca. */
export const alignGain = (casterDeg: number): number => trail(casterDeg) / BASE_TRAIL;
