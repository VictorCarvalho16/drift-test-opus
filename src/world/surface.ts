import * as T from 'three/webgpu';
import {
  abs,
  cameraViewMatrix,
  clamp,
  float,
  max,
  normalize,
  normalWorld,
  positionWorld,
  select,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { Float, Stage, Vec2, Vec3 } from './stage';

/**
 * Superfícies fotografadas, uma textura por superfície (`tools/textures/`).
 * R e G = inclinação; B = rugosidade; A = tom. Tudo relativo à média: a cor continua vindo do material.
 */
export type SurfaceName = 'asphalt' | 'plaster' | 'concrete';
export type Surfaces = Readonly<Record<SurfaceName, T.Texture>>;

interface Look {
  /** Quantos metros a foto cobre, segundo o autor. */
  meters: number;
  /** Segunda leitura, esticada tantas vezes: é o que se vê de longe, quando o grão real já some. */
  far: number;
  /** Força do claro e escuro, e do relevo, em cada leitura. */
  tone: [near: number, far: number];
  slope: [near: number, far: number];
}
const LOOK: Record<SurfaceName, Look> = {
  asphalt: { meters: 2, far: 3.3, tone: [0.7, 0.55], slope: [1.4, 0.9] },
  plaster: { meters: 2, far: 3.1, tone: [3.4, 4.6], slope: [3, 3] },
  concrete: { meters: 2.71, far: 1.7, tone: [3, 2.8], slope: [3, 2.2] },
};

/** Superfície lisa, sem desenho: vale nos testes e quando o arquivo não carrega. */
export function plainSurfaces(): Surfaces {
  const flat = new T.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
  flat.needsUpdate = true;
  return { asphalt: flat, plaster: flat, concrete: flat };
}

export interface Skin {
  /** Clareia ou escurece a cor: 1 é a média. */
  tone: Float;
  /** Somar à rugosidade: 0 é a média. */
  rough: Float;
  /** Quanto a normal entorta, no mundo. */
  tilt: Vec3;
}

/** Altura das lâmpadas da rua: abaixo delas a luz vem de cima; acima, de baixo. */
const LAMP_HEIGHT = 7;
/**
 * Relevo de parede na luz dos postes. A textura de luz não diz de onde ela vem, então vale a altura:
 * o que está virado para a lâmpada clareia e o resto escurece.
 */
export const lampRelief = (tilt: Vec3): Float =>
  clamp(
    tilt.y
      .mul(clamp(float(LAMP_HEIGHT).sub(positionWorld.y).div(4), -1, 1))
      .mul(1.5)
      .add(1),
    0.35,
    1.8,
  );

interface Reading {
  tone: Float;
  rough: Float;
  slope: Vec2;
}
/** Lê a foto em duas escalas. A segunda vai girada, para as repetições não casarem. */
function read(stage: Stage, name: SurfaceName, at: Vec2): Reading {
  const look = LOOK[name];
  const layer = (uv: Vec2, i: 0 | 1): Reading => {
    const t = texture(stage.surfaces[name], uv);
    return {
      tone: max(t.a.mul(2).sub(1).mul(look.tone[i]).add(1), 0.15),
      rough: t.b.sub(0.5),
      slope: t.rg.mul(2).sub(1).mul(look.slope[i]),
    };
  };
  const a = layer(at.div(look.meters), 0);
  const q = at.div(look.meters * look.far);
  const b = layer(vec2(q.y, q.x.negate()).add(vec2(0.37, 0.71)), 1);
  return {
    tone: a.tone.mul(b.tone),
    rough: a.rough.add(b.rough),
    slope: a.slope.add(vec2(b.slope.y.negate(), b.slope.x)),
  };
}

/** Asfalto visto de cima. */
export function asphalt(stage: Stage): Skin {
  const { tone, rough, slope } = read(stage, 'asphalt', positionWorld.xz);
  return { tone, rough, tilt: vec3(slope.x, 0, slope.y) };
}

/** Parede em qualquer direção: a foto fica em pé nela. No que é deitado (laje, tampo), vista de cima. */
export function onWall(stage: Stage, name: 'plaster' | 'concrete'): Skin {
  const p = positionWorld;
  const side = normalize(vec2(normalWorld.z, normalWorld.x.negate()).add(vec2(1e-4, 0)));
  const lying = abs(normalWorld.y).greaterThan(0.7);
  const at = select(lying, p.xz, vec2(p.x.mul(side.x).add(p.z.mul(side.y)), p.y.negate())) as Vec2;
  const { tone, rough, slope } = read(stage, name, at);
  const { x, y } = slope;
  const tilt = select(lying, vec3(x, 0, y), vec3(side.x.mul(x), y.negate(), side.y.mul(x))) as Vec3;
  return { tone, rough, tilt };
}

/** Entorta uma normal da câmera pela inclinação da foto. */
export const bent = (normalOfView: Vec3, tilt: Vec3): Vec3 =>
  normalize(normalOfView.add(cameraViewMatrix.mul(vec4(tilt, 0)).xyz));
