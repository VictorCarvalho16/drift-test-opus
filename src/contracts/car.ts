export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export interface Quat extends Vec3 {
  w: number;
}
/** Posição no plano do chão e direção do nariz (rad, positivo para a esquerda; 0 = +Z). */
export interface Pose {
  x: number;
  z: number;
  heading: number;
}

/** Rodas: 0 dianteira esquerda, 1 dianteira direita, 2 traseira esquerda, 3 traseira direita. */
export type WheelId = 0 | 1 | 2 | 3;

/** Comando já pronto para o carro. `steer` é a fração do batente: +1 = todo para a esquerda. */
export interface DriverInput {
  throttle: number;
  brake: number;
  handbrake: number;
  clutch: number;
  steer: number;
  /** -1 ré, 1..5 marchas. */
  gear: number;
}

/** O que o jogador pede, antes das assistências. `steer` vai de -1 (direita) a +1 (esquerda). */
export interface RawControls {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: number;
  clutch: number;
  /** Pedido de troca nesta leitura: -1, 0 ou +1. */
  shift: number;
}

export interface WheelState {
  omega: number;
  /** Giro acumulado, para a animação (rad). */
  spin: number;
  steer: number;
  /** Compressão além da posição estática (m). */
  travel: number;
  /** Inclinação em relação ao solo; negativo = topo para dentro (rad). */
  camber: number;
  /** Quanto do atrito lateral sobra depois do efeito do camber (1 = ideal). */
  camberFactor: number;
  load: number;
  slipAngle: number;
  slipRatio: number;
  /** Velocidade da borracha contra o chão (m/s). */
  slipSpeed: number;
  fx: number;
  fy: number;
  /** Fração do limite de aderência em uso, de 0 a 1. */
  gripUse: number;
  /** Deslizamento combinado em relação ao pico: acima de 1, o pneu escorrega. */
  peakUse: number;
  /** Passou do pico: o pneu está escorregando. */
  sliding: boolean;
  contact: boolean;
  /** Ponto de contato no mundo. */
  point: Vec3;
}

/** Batida e raspão da carroceria. Só informa: a física não depende disto. */
export interface BodyContact {
  /** Número de batidas até agora; muda quando acontece uma nova. */
  hits: number;
  /** Tamanho da última batida (m/s): quanto a velocidade do carro mudou; em cone, a velocidade do carro. */
  hitSpeed: number;
  hitCone: boolean;
  /** Velocidade com que a carroceria raspa em muro ou chão agora (m/s). */
  scrape: number;
}

export interface CarSnapshot {
  time: number;
  step: number;
  position: Vec3;
  rotation: Quat;
  velocity: Vec3;
  /** Direção do nariz (rad). */
  heading: number;
  yawRate: number;
  speed: number;
  /** Velocidade para a frente do carro (m/s, negativa em ré). */
  forwardSpeed: number;
  /** Ângulo de drift com sinal: positivo = nariz para dentro de uma curva à esquerda (rad). */
  driftAngle: number;
  rpm: number;
  gear: number;
  limiter: boolean;
  /** Quanto o turbo está cheio, de 0 a 1. Com o turbo original só serve ao som: a força não espera por ele. */
  boost: number;
  /** Potência entregue às rodas traseiras (W). */
  wheelPower: number;
  input: DriverInput;
  body: BodyContact;
  wheels: [WheelState, WheelState, WheelState, WheelState];
}

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const wheel = (): WheelState => ({
  omega: 0,
  spin: 0,
  steer: 0,
  travel: 0,
  camber: 0,
  camberFactor: 1,
  load: 0,
  slipAngle: 0,
  slipRatio: 0,
  slipSpeed: 0,
  fx: 0,
  fy: 0,
  gripUse: 0,
  peakUse: 0,
  sliding: false,
  contact: false,
  point: vec(),
});

export const neutralInput = (): DriverInput => ({
  throttle: 0,
  brake: 0,
  handbrake: 0,
  clutch: 0,
  steer: 0,
  gear: 1,
});
/** A embreagem pode vir só do freio de mão, sem pedido direto do piloto. */
export const isAutoClutch = (input: CarSnapshot['input'], raw: RawControls): boolean =>
  raw.clutch === 0 && input.handbrake > 0.5 && input.clutch > 0;

export const neutralControls = (): RawControls => ({
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: 0,
  clutch: 0,
  shift: 0,
});

export const createSnapshot = (): CarSnapshot => ({
  time: 0,
  step: 0,
  position: vec(),
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  velocity: vec(),
  heading: 0,
  yawRate: 0,
  speed: 0,
  forwardSpeed: 0,
  driftAngle: 0,
  rpm: 0,
  gear: 1,
  limiter: false,
  boost: 0,
  wheelPower: 0,
  input: neutralInput(),
  body: { hits: 0, hitSpeed: 0, hitCone: false, scrape: 0 },
  wheels: [wheel(), wheel(), wheel(), wheel()],
});
