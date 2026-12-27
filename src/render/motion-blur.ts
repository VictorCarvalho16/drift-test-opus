import * as T from 'three/webgpu';
import {
  float,
  Fn,
  getScreenPosition,
  getViewPosition,
  interleavedGradientNoise,
  min,
  screenCoordinate,
  step,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';

/** Tempo de exposição simulado (s): meia volta de obturador a 60 quadros por segundo. */
const EXPOSURE = 1 / 120;
/** Rastro mais longo, em fração da tela. */
const LONGEST = 0.03;
const SAMPLES = 8;
/** Deslocamento da câmera num quadro que só pode ser corte (m). */
const JUMP = 4;

/** Parte do movimento do quadro que vira rastro. Zero em pausa e em corte. */
export function shutter(dt: number, moved: number, cut: boolean): number {
  if (cut || dt <= 0 || moved > JUMP) return 0;
  return Math.min(1, EXPOSURE / dt);
}

/**
 * Desfoque de movimento do replay, tirado da profundidade: o cenário é parado e o carro é um corpo rígido,
 * então basta saber onde a câmera e o carro estavam no quadro anterior.
 */
export class MotionBlur {
  private readonly amount = uniform(0);
  private readonly unproject = uniform(new T.Matrix4());
  private readonly toWorld = uniform(new T.Matrix4());
  private readonly toCar = uniform(new T.Matrix4());
  private readonly project = uniform(new T.Matrix4());
  private readonly oldView = uniform(new T.Matrix4());
  /** Do carro de agora para onde o mesmo ponto dele estava no quadro anterior. */
  private readonly oldCar = uniform(new T.Matrix4());
  private readonly seen = { view: new T.Matrix4(), car: new T.Matrix4(), at: new T.Vector3(), any: false };
  private readonly at = new T.Vector3();

  constructor(private readonly cgHeight: number) {}

  /** Chamar uma vez por quadro, com câmera e carro já no lugar. */
  frame(camera: T.PerspectiveCamera, car: T.Object3D, dt: number, cut: boolean): void {
    camera.updateMatrixWorld();
    car.updateMatrixWorld();
    const { seen } = this;
    this.at.setFromMatrixPosition(camera.matrixWorld);
    this.amount.value = shutter(dt, this.at.distanceTo(seen.at), cut || !seen.any);
    this.unproject.value.copy(camera.projectionMatrixInverse);
    this.project.value.copy(camera.projectionMatrix);
    this.toWorld.value.copy(camera.matrixWorld);
    this.toCar.value.copy(car.matrixWorld).invert();
    this.oldView.value.copy(seen.view);
    this.oldCar.value.copy(seen.car);
    seen.view.copy(camera.matrixWorldInverse);
    seen.car.copy(car.matrixWorld);
    seen.at.copy(this.at);
    seen.any = true;
  }

  apply(color: T.TextureNode, depth: T.TextureNode): T.Node<'vec4'> {
    /** Ponto do mundo e se ele é do carro (1) ou do cenário (0). */
    const look = (
      at: T.Node<'vec2'>,
    ): { world: T.Node<'vec4'>; local: T.Node<'vec4'>; car: T.Node<'float'> } => {
      const view = getViewPosition(at, depth.sample(at).r, this.unproject);
      const world = this.toWorld.mul(vec4(view, 1));
      const local = this.toCar.mul(world);
      // Caixa do carro, um dedo acima do chão para não levar o asfalto junto
      const out = local.xyz
        .sub(vec3(0, 0.62 - this.cgHeight + 0.05, 0))
        .abs()
        .sub(vec3(1.1, 0.62, 2.5));
      return { world, local, car: step(out.x.max(out.y).max(out.z), 0) };
    };
    return Fn(() => {
      const here = uv();
      const point = look(here);
      const mine = point.car.toVar();
      const before = point.car.mix(point.world, this.oldCar.mul(point.local));
      const old = getScreenPosition(this.oldView.mul(before).xyz, this.project);
      const path = here.sub(old).mul(this.amount).toVar();
      path.mulAssign(min(1, float(LONGEST).div(path.length().max(1e-5))));
      const shift = interleavedGradientNoise(screenCoordinate.xy).sub(0.5);
      const sum = vec4(color.sample(here)).toVar();
      const weight = float(1).toVar();
      for (let i = 0; i < SAMPLES; i++) {
        const at = here
          .add(
            path.mul(
              shift
                .add(i + 0.5)
                .div(SAMPLES)
                .sub(0.5),
            ),
          )
          .clamp(0, 1);
        // O fundo não puxa a cor do carro, nem o carro a do fundo
        const w = look(at).car.sub(mine).abs().oneMinus();
        sum.addAssign(color.sample(at).mul(w));
        weight.addAssign(w);
      }
      return sum.div(weight);
    })();
  }
}
