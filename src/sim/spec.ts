/** Dados fixos do carro (não ajustáveis). Os valores são hipóteses de um cupê fictício. */
export const DT = 1 / 240;
export const SUBSTEPS = 4;

export const CAR = {
  wheelbase: 2.66,
  track: 1.62,
  cgHeight: 0.48,
  wheelRadius: 0.34,
  wheelInertia: 1.3,
  yawGyration: 1.25,
  pitchGyration: 1.2,
  rollGyration: 0.6,
  /** Altura do ponto de apoio da suspensão acima do CG (m). */
  mountHeight: 0.12,
  /** Curso até o batente a partir da posição estática (m). */
  bumpTravel: 0.07,
  bumpStiffness: 250000,
  motionRatioFront: 0.95,
  motionRatioRear: 0.85,
  rollCenterFront: 0.05,
  rollCenterRear: 0.1,
  /** Parte da rolagem que a suspensão devolve em camber. */
  camberGain: 0.5,
  kpi: (11 * Math.PI) / 180,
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
