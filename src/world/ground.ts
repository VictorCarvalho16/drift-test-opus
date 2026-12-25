import * as T from 'three/webgpu';
import {
  abs,
  atan,
  bumpMap,
  color,
  float,
  floor,
  fract,
  fwidth,
  hash,
  length,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  positionWorld,
  smoothstep,
  step,
  time,
  vec2,
  vec3,
} from 'three/tsl';
import { CIRCLE, EIGHT, HALF_X, HALF_Z } from './patio';

type F = ReturnType<typeof float>;
type V2 = ReturnType<typeof vec2>;

/** Linha pintada: 1 onde a distância `d` ao centro da linha é menor que meia largura, com borda suave. */
const line = (d: F, half: number): F => {
  const w = max(fwidth(d), 0.004);
  return float(1).sub(smoothstep(float(half).sub(w), float(half).add(w), abs(d))) as unknown as F;
};
const from = (p: V2, x: number, z: number): V2 => p.sub(vec2(x, z)) as unknown as V2;

/** Piso do pátio: placas gastas, sal acumulado nas bordas, marcas antigas e pintura de treino. */
export function createGround(): T.Mesh {
  const p = positionWorld.xz as unknown as V2;
  const near = smoothstep(0.35, 0.05, fwidth(p.x).add(fwidth(p.y)));
  const grain = mx_noise_float(p.mul(38)).mul(near);
  const stones = mx_noise_float(p.mul(13)).mul(near);
  const blotch = mx_fractal_noise_float(p.mul(0.11), 3);
  const fine = mx_fractal_noise_float(p.mul(0.9), 2);

  const cell = p.div(7.5);
  const slab = hash(floor(cell.x).add(floor(cell.y).mul(57)).add(1000));
  const edge = abs(fract(cell).sub(0.5)).sub(0.5).mul(7.5);
  const joint = max(line(edge.x as unknown as F, 0.018), line(edge.y as unknown as F, 0.018));

  let c = mix(color('#45484c'), color('#636669'), smoothstep(-0.5, 0.6, blotch));
  c = c
    .mul(slab.mul(0.16).add(0.92))
    .mul(fine.mul(0.12).add(1))
    .mul(grain.mul(0.28).add(1))
    .mul(stones.mul(0.14).add(1));
  // Remendos de asfalto mais novo
  const patch = step(
    0.9,
    hash(
      floor(p.x.div(11))
        .add(floor(p.y.div(5)).mul(131))
        .add(5000),
    ),
  );
  c = mix(c, color('#37373a').mul(grain.mul(0.25).add(1)), patch.mul(0.4));

  // Borracha antiga no círculo e no oito
  const pc = from(p, CIRCLE.x, CIRCLE.z);
  const rc = length(pc) as unknown as F;
  const arcs = mx_noise_float(vec2(rc.mul(2.6), atan(pc.y, pc.x).mul(1.2)))
    .mul(0.5)
    .add(0.5);
  const band = smoothstep(CIRCLE.inner - 1, CIRCLE.inner + 2, rc).mul(
    smoothstep(CIRCLE.outer + 3, CIRCLE.outer - 2, rc),
  );
  let rubber = band.mul(smoothstep(0.35, 0.8, arcs)).mul(0.5);
  const [e1, e2] = EIGHT.map((e) => length(from(p, e.x, e.z)) as unknown as F);
  const near8 = min(e1, e2);
  const arcs8 = mx_noise_float(vec2(near8.mul(2.4), p.x.add(p.y).mul(0.09)))
    .mul(0.5)
    .add(0.5);
  rubber = max(
    rubber,
    smoothstep(5, 8, near8)
      .mul(smoothstep(20, 15, near8))
      .mul(smoothstep(0.4, 0.85, arcs8))
      .mul(0.4),
  );
  c = mix(c, color('#1c1b1c'), rubber);

  // Pintura gasta
  const worn = smoothstep(-0.55, 0.05, mx_fractal_noise_float(p.mul(1.7), 3))
    .mul(0.65)
    .add(0.25);
  const ringPaint = max(
    line(rc.sub(CIRCLE.inner) as unknown as F, 0.13),
    line(rc.sub(CIRCLE.outer) as unknown as F, 0.13),
  );
  c = mix(c, color('#e9e2d0'), ringPaint.mul(worn));
  const dash = step(0.45, fract(atan(p.y.sub(12), p.x.add(55)).mul(9)));
  const loops = max(line(e1.sub(15) as unknown as F, 0.1), line(e2.sub(15) as unknown as F, 0.1));
  c = mix(c, color('#1fa3a3'), loops.mul(dash).mul(worn));
  const lane = line(abs(p.x).sub(4.5) as unknown as F, 0.09)
    .mul(step(p.y, 58))
    .mul(step(-80, p.y))
    .mul(step(0.4, fract(p.y.div(6))));
  c = mix(c, color('#e9e2d0'), lane.mul(worn));
  const start = line(p.y.add(69) as unknown as F, 0.2).mul(step(abs(p.x), 4.5));
  c = mix(c, color('#e9e2d0'), start.mul(worn));

  // Sal junto aos muros, e concreto claro fora do pátio
  const border = min(float(HALF_X).sub(abs(p.x)), float(HALF_Z).sub(abs(p.y)));
  const salt = smoothstep(9, 0, border).mul(smoothstep(-0.25, 0.55, blotch.add(fine.mul(0.6))));
  c = mix(c, color('#cfc8bd'), salt.mul(0.75));
  c = mix(c, color('#857f77').mul(fine.mul(0.2).add(1)), step(border, 0));
  c = mix(c, c.mul(0.45), joint.mul(0.8));

  const m = new T.MeshStandardNodeMaterial();
  m.colorNode = c;
  m.roughnessNode = mix(float(0.88), float(0.62), smoothstep(0, 0.7, blotch))
    .sub(rubber.mul(0.25))
    .add(ringPaint.mul(-0.12));
  m.normalNode = bumpMap(grain.mul(0.006).add(stones.mul(0.01)).sub(joint.mul(0.012)), float(1));
  const g = new T.Mesh(new T.PlaneGeometry(1400, 1800).rotateX(-Math.PI / 2).translate(550, 0, 0), m);
  g.receiveShadow = true;
  return g;
}

/** Mar com ondulação animada no próprio material. */
export function createSea(): T.Mesh {
  const p = positionWorld.xz;
  const t = time.mul(0.35);
  const far = smoothstep(500, 40, length(p.sub(vec2(-150, 0))));
  const h = mx_noise_float(vec3(p.x.mul(0.16), p.y.mul(0.3), t))
    .mul(0.55)
    .add(
      mx_noise_float(vec3(p.x.mul(0.6), p.y.mul(0.9), t.mul(1.8)))
        .mul(0.18)
        .mul(far),
    );
  const m = new T.MeshStandardNodeMaterial({ metalness: 0 });
  m.colorNode = mix(color('#0f3540'), color('#1b5a63'), smoothstep(-0.3, 0.5, h));
  m.roughnessNode = float(0.2);
  m.normalNode = bumpMap(h.mul(0.9), float(1));
  return new T.Mesh(new T.PlaneGeometry(1400, 1800).rotateX(-Math.PI / 2).translate(-850, -1.6, 0), m);
}
