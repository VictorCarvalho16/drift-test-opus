import * as T from 'three/webgpu';
import {
  Fn,
  float,
  interleavedGradientNoise,
  max,
  mix,
  screenCoordinate,
  texture,
  vogelDiskSample,
} from 'three/tsl';
import type { Float, Vec2, Vec3 } from '../world';

const UP = new T.Vector3(0, 1, 0);
const ORIGIN = new T.Vector3();

/**
 * Leva o centro da sombra ao ponto mais próximo que cai num número inteiro de texels, visto da luz.
 * Assim, com o carro andando, cada objeto parado ocupa sempre os mesmos texels e a borda não treme.
 */
export function shadowCenter(
  at: T.Vector3,
  light: T.Vector3,
  half: { x: number; y: number },
  texels: number,
): T.Vector3 {
  const view = new T.Matrix4().lookAt(light, ORIGIN, UP);
  const right = new T.Vector3();
  const up = new T.Vector3();
  const back = new T.Vector3();
  view.extractBasis(right, up, back);
  const snap = (axis: T.Vector3, size: number): number => {
    const step = (size * 2) / texels;
    return Math.round(at.dot(axis) / step) * step;
  };
  const x = snap(right, half.x);
  const y = snap(up, half.y);
  const z = at.dot(back);
  return at.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(back, z);
}

/** Distâncias (m) entre o que faz a sombra e o chão, e a borda em cada uma, em texels. */
const SPREAD = { near: 1.2, mid: 3.5, far: 9, midFrom: 4, farFrom: 16 };
const SEARCH = 5;
const TAPS = 12;

/**
 * Penumbra que cresce com a distância: firme junto ao pneu, larga na sombra de um prédio (VIS-03).
 * O mapa só responde "está na sombra nesta profundidade?". Repetir a pergunta mais perto da luz
 * separa quem está longe do chão de quem está encostado nele, sem ler a profundidade crua.
 */
export function softShadow(
  depthRange: number,
  texels: number,
): NonNullable<T.DirectionalLight['shadow']['filterNode']> {
  return Fn(({ depthTexture, shadowCoord }: { depthTexture: T.DepthTexture; shadowCoord: Vec3 }) => {
    const phi = interleavedGradientNoise(screenCoordinate.xy).mul(Math.PI * 2);
    const lit = (radius: Float, taps: number, lift: number): Float => {
      let sum: Float = float(0);
      for (let i = 0; i < taps; i++) {
        const at = shadowCoord.xy.add((vogelDiskSample(i, taps, phi) as Vec2).mul(radius.div(texels)));
        sum = sum.add(
          texture(depthTexture, at).compare(shadowCoord.z.sub(lift / depthRange)) as unknown as Float,
        );
      }
      return sum.div(taps);
    };
    const wide = float(SPREAD.far);
    const all = max(lit(wide, SEARCH, 0).oneMinus(), 0.001);
    const mid = lit(wide, SEARCH, SPREAD.midFrom).oneMinus().div(all).clamp(0, 1);
    const far = lit(wide, SEARCH, SPREAD.farFrom).oneMinus().div(all).clamp(0, 1);
    return lit(mix(mix(float(SPREAD.near), float(SPREAD.mid), mid), wide, far), TAPS, 0);
  }) as unknown as NonNullable<T.DirectionalLight['shadow']['filterNode']>;
}
