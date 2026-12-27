import {
  createSnapshot,
  degToRad,
  TOE_ZOOM,
  type ParamId,
  type SetupParams,
  type TrackDef,
} from '../contracts';
import type { GameView } from '../render';
import { cgHeight, restPose } from '../sim';

/** Ajustes que só aparecem com o volante no batente. */
const STEERED: readonly ParamId[] = ['steerLockDeg', 'ackermann'];
const ZOOMED: readonly ParamId[] = ['toeFrontDeg', 'toeRearDeg'];

export interface ShowroomScene {
  track: TrackDef;
  setup: SetupParams;
  focus: readonly ParamId[];
  props: Float32Array;
  calm: boolean;
}

/** O carro parado na largada, com o ajuste da tela, ao lado do menu. A simulação não é tocada. */
export class Showroom {
  active = false;
  private readonly car = createSnapshot();
  /** Desenhar em quadros cheios até este instante; depois, dez por segundo bastam. */
  private until = 0;

  constructor(private readonly view: GameView) {}

  get busy(): boolean {
    return this.active && performance.now() < this.until;
  }
  /** Algo mudou: mostra sem esperar o próximo quadro lento. */
  wake(): void {
    this.until = performance.now() + 300;
  }
  open(): void {
    this.active = true;
    this.view.openGarage();
    this.wake();
  }
  close(): void {
    this.active = false;
    this.view.closeGarage();
  }
  turn(yaw: number, pitch: number): void {
    if (!this.active) return;
    this.view.turnGarage(yaw, pitch);
    this.wake();
  }

  draw({ track, setup, focus, props, calm }: ShowroomScene, dt: number): void {
    const shown = focus.some((id) => ZOOMED.includes(id))
      ? { ...setup, toeFrontDeg: setup.toeFrontDeg * TOE_ZOOM, toeRearDeg: setup.toeRearDeg * TOE_ZOOM }
      : setup;
    const steer = focus.some((id) => STEERED.includes(id)) ? degToRad(setup.steerLockDeg) : 0;
    restPose(this.car, shown, track.spawn, steer);
    this.view.fit(setup.frontWeight, cgHeight(setup));
    const look = { focus, setup, free: free(), calm };
    if (this.view.drawGarage(this.car, look, props, dt)) this.wake();
  }
}

/** Parte da tela que o painel não cobre: à esquerda dele ou, com o celular em pé, acima. */
function free(): [number, number] {
  const r = document.querySelector('#menu .menu')?.getBoundingClientRect();
  if (!r) return [1, 1];
  return r.left > 1
    ? [Math.max(0.2, r.left / window.innerWidth), 1]
    : [1, Math.max(0.2, r.top / window.innerHeight)];
}
