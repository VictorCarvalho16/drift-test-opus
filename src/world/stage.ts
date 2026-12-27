import * as T from 'three/webgpu';
import { exp, max, positionWorld, renderGroup, texture, uniform, vec2 } from 'three/tsl';
import type { Quality, Weather } from '../contracts';
import type { Surfaces } from './surface';

export type Float = T.Node<'float'>;
export type Vec2 = T.Node<'vec2'>;
export type Vec3 = T.Node<'vec3'>;

/** Segundos da cena, para o que se move sozinho: vento, público, mar e farol. Para no modo foto. */
export const sceneTime = uniform(0).setGroup(renderGroup);

/** Camadas: a sombra e o reflexo desenham só o que se inscreve neles. */
export const LAYER = { main: 0, reflection: 1, shadow: 2 } as const;
export interface Passes {
  shadow?: boolean;
  reflection?: boolean;
}
/** Diz em quais passagens o objeto entra, além da imagem principal. */
export function passes<O extends T.Object3D>(o: O, p: Passes): O {
  o.traverse((c) => {
    if (p.reflection) c.layers.enable(LAYER.reflection);
    else c.layers.disable(LAYER.reflection);
    if (p.shadow) c.layers.enable(LAYER.shadow);
    else c.layers.disable(LAYER.shadow);
    c.castShadow = !!p.shadow;
    c.receiveShadow = true;
  });
  return o;
}

/** Uma fonte pequena de luz da rua, já projetada no chão. */
export interface Lamp {
  x: number;
  z: number;
  radius: number;
  color: string;
  power: number;
}

const SIZE = 512;
/**
 * Luz de todos os postes e letreiros numa textura vista de cima.
 * Uma leitura por pixel substitui dezenas de luzes reais, nos três presets.
 */
export class GlowMap {
  readonly texture: T.DataTexture;
  private readonly data = new Uint16Array(SIZE * SIZE * 4);
  private readonly span: number;

  constructor(
    lamps: Lamp[],
    private readonly cx: number,
    private readonly cz: number,
    half: number,
  ) {
    this.span = half * 2;
    const rgb = new Float32Array(SIZE * SIZE * 3);
    const texel = this.span / SIZE;
    const c = new T.Color();
    for (const l of lamps) {
      c.set(l.color);
      const col = (l.x - cx + half) / texel;
      const row = (l.z - cz + half) / texel;
      const reach = Math.ceil((l.radius * 2.4) / texel);
      for (let j = Math.max(1, Math.floor(row) - reach); j < Math.min(SIZE - 1, row + reach); j++)
        for (let i = Math.max(1, Math.floor(col) - reach); i < Math.min(SIZE - 1, col + reach); i++) {
          const d = (Math.hypot(i + 0.5 - col, j + 0.5 - row) * texel) / l.radius;
          const k = l.power * Math.pow(1 + d * d * 1.4, -2.2) * Math.max(0, 1 - d / 2.4);
          const o = (j * SIZE + i) * 3;
          rgb[o] += c.r * k;
          rgb[o + 1] += c.g * k;
          rgb[o + 2] += c.b * k;
        }
    }
    const half16 = T.DataUtils.toHalfFloat;
    for (let i = 0; i < SIZE * SIZE; i++) {
      for (let k = 0; k < 3; k++) this.data[i * 4 + k] = half16(rgb[i * 3 + k]);
      this.data[i * 4 + 3] = half16(1);
    }
    this.texture = new T.DataTexture(this.data, SIZE, SIZE, T.RGBAFormat, T.HalfFloatType);
    this.texture.minFilter = this.texture.magFilter = T.LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** Luz que chega ao plano do chão no ponto dado (nó). */
  at(xz: Vec2): Vec3 {
    const uv = xz.sub(vec2(this.cx, this.cz)).div(this.span).add(0.5);
    return texture(this.texture, uv).rgb;
  }
}

/** O que todos os materiais do mundo compartilham. */
export interface Stage {
  readonly quality: Quality;
  readonly weather: Weather;
  readonly night: boolean;
  readonly shadow: boolean;
  readonly density: number;
  readonly surfaces: Surfaces;
  readonly glow: GlowMap | null;
  readonly reflection: T.ReflectorNode | null;
  /** Posição no chão e direção do carro (x, z, seno, cosseno), para a sombra de contato. */
  readonly car: T.UniformNode<'vec4', T.Vector4>;
}
export const carUniform = (): Stage['car'] => uniform(new T.Vector4(0, 0, 0, 1));

/** Soma a luz dos postes à cor do material. Atenua com a altura, porque a textura só conhece o chão. */
export function streetLit(
  m: T.MeshStandardNodeMaterial,
  albedo: Vec3,
  stage: Stage,
  glowing?: Vec3,
  relief?: Float,
): void {
  m.colorNode = albedo;
  if (stage.glow) {
    const fall = exp(max(positionWorld.y.sub(4), 0).mul(-0.22));
    const lamp = albedo.mul(stage.glow.at(positionWorld.xz)).mul(relief ? fall.mul(relief) : fall);
    m.emissiveNode = glowing ? glowing.add(lamp) : lamp;
  } else if (glowing) m.emissiveNode = glowing;
}

/** Escurece o chão embaixo do carro: sem isso ele parece flutuar na luz dos postes. */
export function underCar(stage: Stage): Float {
  const d = positionWorld.xz.sub(stage.car.xy);
  const side = d.x.mul(stage.car.w).sub(d.y.mul(stage.car.z)).abs().sub(0.7);
  const along = d.x.mul(stage.car.z).add(d.y.mul(stage.car.w)).abs().sub(1.85);
  const out = max(vec2(side, along), vec2(0, 0)).length();
  const inside = max(side, along).min(0);
  return out.add(inside).smoothstep(-0.35, 0.75).mul(0.8).add(0.2) as Float;
}
