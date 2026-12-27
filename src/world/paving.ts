import * as T from 'three/webgpu';
import {
  abs,
  bumpMap,
  cameraPosition,
  float,
  fwidth,
  max,
  mix,
  mx_noise_float,
  normalize,
  positionWorld,
  pow,
  reflector,
  saturate,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import type { Quality } from '../contracts';
import { LAYER, streetLit, underCar, type Float, type Stage, type Vec2, type Vec3 } from './stage';
import { bent, type Skin } from './surface';

/** Linha pintada: 1 onde a distância `d` ao centro da linha é menor que meia largura, com borda suave. */
export const line = (d: Float, half: number): Float => {
  const w = max(fwidth(d), 0.004);
  return smoothstep(float(half).sub(w), float(half).add(w), abs(d)).oneMinus();
};

/** Fração da resolução da tela usada no reflexo. Zero = sem a passagem extra. */
const REFLECTION: Record<Quality, number> = { alto: 0.6, medio: 0.36, baixo: 0 };

/** Espelho do chão. Desenha só a camada de reflexo: carro, prédios, postes e letreiros. */
export function createReflection(quality: Quality, camera: T.Camera): T.ReflectorNode | null {
  const scale = REFLECTION[quality];
  if (!scale) return null;
  const node = reflector({ resolutionScale: scale, bounces: false, generateMipmaps: true });
  node.target.rotateX(-Math.PI / 2);
  node.target.updateMatrixWorld();
  node.reflector.getVirtualCamera(camera).layers.set(LAYER.reflection);
  return node;
}

export interface Paving {
  color: Vec3;
  rough: Float;
  height: Float;
  /** Superfície fotografada: dá o relevo fino. A cor e a rugosidade já vêm com ela. */
  skin?: Skin;
  /** Onde a água empoça mais (0 a 1), somado ao relevo sorteado. */
  hollow?: Float;
  /** Piso que nunca leva o espelho caro. */
  plain?: boolean;
}

/** Fecha o material de um piso: seco como está, ou úmido com poças e reflexo conforme o preset. */
export function pave(m: T.MeshStandardNodeMaterial, p: Paving, stage: Stage): void {
  const contact = underCar(stage);
  if (!stage.night) {
    // Um pouco mais fraco que à noite, para não somar com a sombra do sol. Zero não serve: na rua já
    // sombreada pelos prédios, só isto prende o carro no chão
    m.colorNode = p.color.mul(mix(float(1), contact, stage.shadow ? 0.75 : 1));
    m.roughnessNode = p.rough;
    const bump = bumpMap(p.height, float(1)) as unknown as Vec3;
    m.normalNode = p.skin ? bent(bump, p.skin.tilt) : bump;
    return;
  }
  const xz = positionWorld.xz;
  const pool = mx_noise_float(xz.mul(0.13))
    .add(mx_noise_float(xz.mul(0.47)).mul(0.35))
    .add(p.hollow ?? 0)
    // As pedras saem da água antes do piche: a beira da poça fica granulada
    .sub(p.skin ? p.skin.tone.sub(1).mul(0.05) : 0);
  const mirror = p.plain ? null : stage.reflection;
  const puddle = smoothstep(mirror ? 0.16 : 0.08, mirror ? 0.34 : 0.5, pool);
  // Umidade: manchas largas, independentes das poças. Onde é baixa, o asfalto está quase seco e fosco
  const damp = max(smoothstep(-0.3, 0.35, mx_noise_float(xz.mul(0.045).add(57)).add(pool.mul(0.35))), puddle);
  const albedo = p.color.mul(mix(mix(float(0.52), float(0.34), damp), float(0.15), puddle)).mul(contact);
  const toEye = cameraPosition.sub(positionWorld);
  const grazing = float(1).sub(saturate(normalize(toEye).y));
  const fresnel = pow(grazing, 5).mul(0.8).add(0.035);
  let shine: Vec3;
  if (mirror) {
    // Asfalto úmido: borrado e esticado na vertical. Poça: nítido, quase sem tremor.
    const near = float(1).div(toEye.length().mul(0.12).add(1));
    const shake = vec2(mx_noise_float(xz.mul(11)), mx_noise_float(xz.mul(11).add(31))).mul(near);
    const uv = (mirror as unknown as { uvNode: Vec2 }).uvNode;
    const read = (offset: Vec2, level: number): Vec3 => mirror.sample(uv.add(offset)).level(float(level)).rgb;
    const grain = shake.mul(vec2(0.012, 0.05));
    const smear =
      stage.quality === 'alto'
        ? read(grain.add(vec2(0, 0.05)), 4.4)
            .add(read(grain, 4.2))
            .add(read(grain.sub(vec2(0, 0.05)), 4.4))
            .div(3)
        : read(grain, 3.6);
    const sharp = read(shake.mul(0.0035), 0);
    shine = mix(
      smear.mul(fresnel).mul(mix(float(0.18), float(0.5), damp)),
      sharp.mul(fresnel.mul(1.15)),
      puddle,
    );
    m.roughnessNode = mix(float(0.88), float(0.72), damp);
  } else {
    // Sem espelho: a luz dos postes é procurada onde o raio refletido passaria a 7 m de altura
    const reach = toEye.xz.negate().div(max(toEye.y, 0.3)).mul(7);
    const far = stage.glow ? stage.glow.at(xz.add(reach)) : vec3(0, 0, 0);
    shine = far
      .mul(far.dot(vec3(0.3, 0.6, 0.1)))
      .mul(0.2)
      .mul(fresnel)
      .mul(smoothstep(4, 14, toEye.length()))
      .mul(mix(mix(float(0.15), float(0.4), damp), float(1.2), puddle));
    m.roughnessNode = mix(mix(float(0.75), float(0.5), damp), float(0.12), puddle);
  }
  streetLit(m, albedo, stage, shine.mul(contact));
  const bump = bumpMap(p.height.mul(puddle.oneMinus()), float(1)) as unknown as Vec3;
  m.normalNode = p.skin ? bent(bump, p.skin.tilt.mul(puddle.oneMinus())) : bump;
}
