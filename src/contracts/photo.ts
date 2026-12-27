/** Câmera livre do modo foto: quanto cada eixo está sendo pedido agora, de -1 a +1. */
export interface FlyControls {
  /** Para os lados, positivo para a direita. */
  right: number;
  up: number;
  forward: number;
  /** Girar, positivo para a esquerda, como no carro. */
  yaw: number;
  pitch: number;
  zoom: number;
}
export const stillFly = (): FlyControls => ({ right: 0, up: 0, forward: 0, yaw: 0, pitch: 0, zoom: 0 });
/** Aproximação em relação à lente normal do jogo. O mínimo cabe a lente aberta do celular em pé. */
export const PHOTO_ZOOM: readonly [number, number] = [0.45, 6];
