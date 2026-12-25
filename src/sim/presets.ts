import { BASE_SETUP, type SetupParams, type Weather } from '../contracts';

export type SetupPresetId = 'facil' | 'equilibrado' | 'angulo' | 'velocidade' | 'molhado' | 'mal-ajustado';
export interface SetupPreset {
  id: SetupPresetId;
  name: string;
  /** Para que serve, em uma frase. */
  purpose: string;
  /** Piso para o qual o ajuste foi pensado e testado. */
  weather: Weather;
  params: SetupParams;
}

/**
 * Ajustes completos de docs/discovery/setup-and-teaching.md, seção 4. Onde a tabela separa eixos ou itens que o
 * contrato junta (amortecedor por eixo, bloqueio do LSD, torque do motor), vale a média ou o valor fixo do carro.
 * O Mal ajustado foi exagerado (a tabela pede 700/0 só nas barras) para o subesterço perto do limite dobrar.
 */
export const SETUP_PRESETS: readonly SetupPreset[] = [
  {
    id: 'facil',
    name: 'Fácil de aprender',
    purpose: 'A traseira solta com pouca potência e a frente segura mais, para o primeiro drift.',
    weather: 'seco',
    params: {
      ...BASE_SETUP,
      powerCv: 220,
      massKg: 1250,
      camberFrontDeg: -3.5,
      camberRearDeg: -0.5,
      casterDeg: 7,
      toeFrontDeg: -0.05,
      toeRearDeg: 0.15,
      steerLockDeg: 52,
      ackermann: 0.6,
      pressureRear: 36,
      compoundRear: 1,
      springFront: 60,
      springRear: 45,
      reboundZeta: 0.75,
      arbFront: 220,
      arbRear: 170,
      rideHeightMm: 125,
      finalDrive: 4.3,
      brakeBias: 0.72,
    },
  },
  {
    id: 'equilibrado',
    name: 'Equilibrado',
    purpose: 'Ponto de partida: serve para tudo e é a referência das comparações.',
    weather: 'seco',
    params: BASE_SETUP,
  },
  {
    id: 'angulo',
    name: 'Muito ângulo',
    purpose: 'Mais esterço e potência para drifts grandes; perdoa menos.',
    weather: 'seco',
    params: {
      ...BASE_SETUP,
      powerCv: 380,
      massKg: 1250,
      camberFrontDeg: -5.5,
      camberRearDeg: -0.5,
      casterDeg: 6,
      toeFrontDeg: -0.15,
      toeRearDeg: 0.05,
      steerLockDeg: 62,
      ackermann: 0.2,
      compoundFront: 3,
      springFront: 80,
      springRear: 60,
      bumpZeta: 0.475,
      reboundZeta: 0.825,
      arbFront: 280,
      arbRear: 230,
      rideHeightMm: 115,
      finalDrive: 4.3,
      brakeBias: 0.68,
      handbrakeTorque: 2800,
    },
  },
  {
    id: 'velocidade',
    name: 'Alta velocidade',
    purpose: 'Marchas longas e traseira firme para curvas rápidas; difícil de iniciar devagar.',
    weather: 'seco',
    params: {
      ...BASE_SETUP,
      powerCv: 420,
      massKg: 1300,
      camberRearDeg: -1,
      casterDeg: 7,
      toeFrontDeg: -0.05,
      toeRearDeg: 0.2,
      ackermann: 0.1,
      pressureFront: 31,
      pressureRear: 28,
      compoundFront: 3,
      springFront: 95,
      springRear: 70,
      bumpZeta: 0.5,
      reboundZeta: 0.875,
      arbFront: 340,
      arbRear: 250,
      rideHeightMm: 105,
      finalDrive: 3.7,
      brakeBias: 0.72,
    },
  },
  {
    id: 'molhado',
    name: 'Piso molhado',
    purpose: 'Suspensão macia, pneu de rua e pouca potência para a pista molhada.',
    weather: 'molhado',
    params: {
      ...BASE_SETUP,
      powerCv: 200,
      camberFrontDeg: -2.5,
      camberRearDeg: -0.5,
      toeFrontDeg: 0,
      toeRearDeg: 0.15,
      steerLockDeg: 48,
      ackermann: 0.6,
      pressureFront: 31,
      pressureRear: 33,
      compoundFront: 1,
      compoundRear: 1,
      springFront: 50,
      springRear: 40,
      bumpZeta: 0.4,
      reboundZeta: 0.675,
      arbFront: 140,
      arbRear: 100,
      rideHeightMm: 130,
      finalDrive: 3.9,
      brakeBias: 0.68,
      handbrakeTorque: 1600,
    },
  },
  {
    id: 'mal-ajustado',
    name: 'Mal ajustado',
    purpose: 'Um defeito só, para você descobrir: o carro sai de frente e resiste ao drift.',
    weather: 'seco',
    params: { ...BASE_SETUP, springFront: 110, springRear: 35, arbFront: 800, arbRear: 0 },
  },
];
