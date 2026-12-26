import { BASE_SETUP, clamp, degToRad, type SetupParams } from '../contracts';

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
  /** Diferencial de deslizamento limitado: pré-carga (N·m) e bloqueio em tração e freio-motor. */
  lsdPreload: 60,
  lsdAccel: 0.6,
  lsdDecel: 0.4,
  halfExtents: { x: 0.86, y: 0.3, z: 2.02 },
} as const;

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
