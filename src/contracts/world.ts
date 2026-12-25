import type { Pose } from './car';

/** Obstáculo fixo: centro no chão, largura (x local), profundidade (z local) e altura, em metros. */
export interface BoxDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  heading: number;
  kind: 'wall' | 'building' | 'salt';
}
export interface CircleDef {
  x: number;
  z: number;
  inner: number;
  outer: number;
}
/** Ponto do eixo da pista. `width` é a largura útil (m). */
export interface RoutePoint {
  x: number;
  z: number;
  width: number;
}
/** Curva que vale linha na pontuação: de `from` a `to` metros ao longo do eixo. */
export interface CornerDef {
  name: string;
  from: number;
  to: number;
  side: 'esquerda' | 'direita';
}
export type Weather = 'seco' | 'molhado';
/** Dados de uma área de jogo. A simulação usa só as colisões; o mundo visual usa tudo. */
export interface TrackDef {
  id: string;
  name: string;
  spawn: Pose;
  solids: BoxDef[];
  cones: { x: number; z: number }[];
  circles: CircleDef[];
  /** Eixo do circuito, fechado, no sentido de corrida. Ausente no pátio. */
  route?: RoutePoint[];
  corners?: CornerDef[];
}
/** Números por cone em `Simulation.props`: posição (3) e quatérnio (4). */
export const PROP_STRIDE = 7;
export const CONE = { height: 0.7, radius: 0.2, mass: 3.2 } as const;
