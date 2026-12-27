import * as T from 'three/webgpu';
import { attribute, float, positionGeometry, positionLocal, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import { Mesher, type Point } from './kit';
import { sceneTime, streetLit, type Float, type Stage, type Vec3 } from './stage';

/** Para onde sopra: do mar para a cidade, atravessado na reta da orla. */
export const WIND = { x: 0.94, z: 0.34 } as const;

/** Força do vento em cada lugar, de 0,35 a 1: rajadas que atravessam a cena. Com garoa venta mais. */
function gust(stage: Stage): Float {
  const run = positionLocal.x.mul(WIND.x).add(positionLocal.z.mul(WIND.z));
  const a = sin(sceneTime.mul(0.7).sub(run.mul(0.045)));
  const b = sin(sceneTime.mul(0.31).sub(run.mul(0.021)).add(1.7));
  const k = a.mul(b).mul(0.3).add(0.68);
  return (stage.night ? k : k.mul(0.72)) as Float;
}

/**
 * Palmeira ao vento: o tronco verga com a altura e as folhas balançam com a distância do topo.
 * Tudo sai da posição no mundo, então tronco e copa continuam juntos.
 */
export function palmSway(stage: Stage, top: T.Vector3, crown: boolean): Vec3 {
  const g = gust(stage);
  const bend = positionGeometry.y.div(top.y).min(1).pow(2);
  const swing = sin(sceneTime.mul(1.25).sub(positionLocal.x.mul(0.11)).sub(positionLocal.z.mul(0.17)));
  const push = swing.mul(0.16).add(0.24).mul(g).mul(bend);
  const moved = positionLocal.add(vec3(push.mul(WIND.x), 0, push.mul(WIND.z)));
  if (!crown || stage.quality === 'baixo') return moved as Vec3;
  const out = positionGeometry.xz.sub(vec2(top.x, top.z)).length();
  const beat = positionLocal.x.mul(1.3).add(positionLocal.z.mul(1.9));
  const flap = sin(sceneTime.mul(4.3).sub(beat))
    .mul(0.6)
    .add(sin(sceneTime.mul(7.1).add(beat.mul(1.6))).mul(0.4));
  const lift = flap.mul(0.028).mul(out.pow(1.5)).mul(g);
  const drag = out.mul(0.07).mul(g);
  return moved.add(vec3(drag.mul(WIND.x), lift, drag.mul(WIND.z))) as Vec3;
}

/** Panos: cor e, por canto, direção do balanço (x, z), amplitude (m) e fase. */
export class Cloth extends Mesher {
  constructor() {
    super({ tone: 3, sway: 4 });
  }

  /** Retângulo solto numa ponta: `hold` prende os cantos com amplitude zero. */
  pane(p: readonly [Point, Point, Point, Point], tone: readonly number[], sway: readonly number[]): void {
    this.quad(p, { tone, sway });
  }

  /** Bandeira num mastro, já aberta a favor do vento. `paint` dá a cor de cada quadrado. */
  flag(
    x: number,
    y: number,
    z: number,
    size: [number, number],
    paint: (u: number, v: number) => readonly number[],
  ): void {
    const [N, M] = [10, 4];
    const phase = x * 0.7 + z * 1.1;
    const point = (i: number, j: number): Point => {
      const u = i / N;
      const along = u * size[0];
      // A ponta solta cai um pouco
      return [x + WIND.x * along, y - (j / M) * size[1] - u * u * 0.22 * size[0], z + WIND.z * along];
    };
    const sway = (i: number): number[] => {
      const u = i / N;
      return [-WIND.z, WIND.x, 0.17 * size[0] * u ** 0.8, phase + u * 6.5];
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++)
        this.pane(
          [point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), point(i, j)],
          paint((i + 0.5) / N, (j + 0.5) / M),
          [...sway(i), ...sway(i + 1), ...sway(i + 1), ...sway(i)],
        );
  }

  mesh(stage: Stage): T.Mesh {
    const m = new T.MeshStandardNodeMaterial({ roughness: 0.85, side: T.DoubleSide });
    const sway = attribute<'vec4'>('sway', 'vec4');
    const g = gust(stage);
    const a = sway.w.sub(sceneTime.mul(5.2));
    const b = sway.w.mul(1.7).sub(sceneTime.mul(8.3));
    const wave = sin(a).mul(0.75).add(sin(b).mul(0.25)).mul(sway.z).mul(g);
    m.positionNode = positionLocal.add(vec3(sway.x.mul(wave), 0, sway.y.mul(wave)));
    // A dobra que se afasta escurece: o pano continua um plano para a luz
    const fold = sin(a.add(1.2))
      .mul(smoothstep(0, 0.3, sway.z))
      .mul(0.22);
    const c = attribute<'vec3'>('tone', 'vec3').mul(float(0.95).add(fold));
    streetLit(m, stage.night ? c.mul(0.8) : c, stage);
    return new T.Mesh(this.build(), m);
  }
}
