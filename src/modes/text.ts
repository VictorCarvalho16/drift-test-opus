import type { ParamId } from '../contracts';

export { nf } from '../coach/text';

/** Nome de cada ajuste no meio de uma frase. */
export const PARAM_NAMES: Record<ParamId, string> = {
  powerCv: 'a potência',
  turbo: 'o turbo',
  massKg: 'a massa',
  frontWeight: 'a distribuição de peso',
  camberFrontDeg: 'o camber dianteiro',
  camberRearDeg: 'o camber traseiro',
  casterDeg: 'o cáster',
  toeFrontDeg: 'a convergência dianteira',
  toeRearDeg: 'a convergência traseira',
  steerLockDeg: 'o ângulo máximo de esterço',
  ackermann: 'o Ackermann',
  pressureFront: 'a pressão dianteira',
  pressureRear: 'a pressão traseira',
  compoundFront: 'o composto dianteiro',
  compoundRear: 'o composto traseiro',
  springFront: 'a mola dianteira',
  springRear: 'a mola traseira',
  bumpZeta: 'o amortecedor na compressão',
  reboundZeta: 'o amortecedor na extensão',
  arbFront: 'a barra dianteira',
  arbRear: 'a barra traseira',
  rideHeightMm: 'a altura do carro',
  diff: 'o diferencial',
  finalDrive: 'a relação final',
  gear1: 'a 1ª marcha',
  gear2: 'a 2ª marcha',
  gear3: 'a 3ª marcha',
  gear4: 'a 4ª marcha',
  gear5: 'a 5ª marcha',
  brakeBias: 'a divisão do freio',
  handbrakeTorque: 'a força do freio de mão',
};
