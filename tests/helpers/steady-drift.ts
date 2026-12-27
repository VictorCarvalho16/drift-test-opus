import { GRAVITY } from '../../src/contracts';
import {
  lateralPeakScale,
  loadFactor,
  loadFactorLong,
  PRESSURE_OPTIMUM,
  tireForce,
  type TireForce,
  type TireSpec,
} from '../../src/sim/tire';

/** Carro medido em pista, com o que o artigo publica. */
export interface MeasuredCar {
  mass: number;
  /** Do centro de gravidade a cada eixo (m). */
  a: number;
  b: number;
  cg: number;
  track: number;
  /** Parte da transferência lateral que passa pelo eixo de trás. */
  rearTransfer: number;
}
export interface SteadyDrift {
  speed: number;
  steerDeg: number;
  /** Velocidade da borracha traseira em relação ao carro. */
  wheelRatio: number;
}

/**
 * Drift em regime calculado só com o pneu do jogo: acha velocidade, esterço e giro que zeram forças e guinada
 * para um raio e um ângulo dados. Rodas de trás com o mesmo deslizamento, como no carro da Stanford.
 */
export function steadyDrift(car: MeasuredCar, t: TireSpec, radius: number, angleDeg: number): SteadyDrift {
  const beta = (-angleDeg * Math.PI) / 180;
  const wheelbase = car.a + car.b;
  const out: TireForce = { fx: 0, fy: 0, rho: 0, use: 0 };
  const residual = ([v, steer, ratio]: number[]): number[] => {
    const r = v / radius;
    const ax = -v * r * Math.sin(beta);
    const ay = v * r * Math.cos(beta);
    const pitch = (car.mass * ax * car.cg) / wheelbase;
    const roll = (car.mass * ay * car.cg) / car.track;
    let [fx, fy, mz] = [0, 0, 0];
    for (const front of [true, false])
      for (const side of [1, -1]) {
        const x = front ? car.a : -car.b;
        const y = (side * car.track) / 2;
        const axle = (car.mass * GRAVITY * (front ? car.b : car.a)) / wheelbase + (front ? -pitch : pitch);
        const load = Math.max(50, axle / 2 - side * roll * (front ? 1 - car.rearTransfer : car.rearTransfer));
        const d = front ? steer : 0;
        const [cs, sn] = [Math.cos(d), Math.sin(d)];
        const wx = v * Math.cos(beta) - r * y;
        const wy = v * Math.sin(beta) + r * x;
        const vx = wx * cs + wy * sn;
        const vy = -wx * sn + wy * cs;
        const surface = front ? vx : vx * ratio;
        const vt = Math.max(Math.abs(surface), Math.abs(vx));
        const peak = t.lat.peakSlip * lateralPeakScale(load, PRESSURE_OPTIMUM);
        const limitX = t.long.mu * load * loadFactorLong(load);
        const limitY = t.lat.mu * load * loadFactor(load);
        tireForce(t, (surface - vx) / vt, -vy / vt, limitX, limitY, out, peak);
        const bx = out.fx * cs - out.fy * sn;
        const by = out.fx * sn + out.fy * cs;
        fx += bx;
        fy += by;
        mz += x * by - y * bx;
      }
    const w = car.mass * GRAVITY;
    return [(fx - car.mass * ax) / w, (fy - car.mass * ay) / w, mz / (w * wheelbase)];
  };
  let best: { x: number[]; e: number } | undefined;
  for (const start of [0.6, 0.8, 1])
    for (const ratio of [1.3, 1.6, 2]) {
      let x = [Math.sqrt(start * GRAVITY * radius), beta * 0.75, ratio];
      let e = Infinity;
      for (let i = 0; i < 200 && e > 1e-9; i++) {
        const f = residual(x);
        e = Math.hypot(...f);
        const j = [0, 1, 2].map((k) => {
          const y = [...x];
          y[k] += 1e-5;
          return residual(y).map((g, m) => (g - f[m]) / 1e-5);
        });
        const step = solve3(j, f);
        const cut = Math.min(1, 0.1 / Math.max(...step.map(Math.abs)));
        x = x.map((q, k) => q - step[k] * cut);
      }
      if (e < (best?.e ?? 1e-6)) best = { x, e };
    }
  if (!best) return { speed: NaN, steerDeg: NaN, wheelRatio: NaN };
  return { speed: best.x[0], steerDeg: (best.x[1] * 180) / Math.PI, wheelRatio: best.x[2] };
}

/** Resolve J·s = f, com as colunas de J em `c` (regra de Cramer). */
function solve3(c: number[][], f: number[]): number[] {
  const det = (p: number[], q: number[], r: number[]): number =>
    p[0] * (q[1] * r[2] - q[2] * r[1]) -
    q[0] * (p[1] * r[2] - p[2] * r[1]) +
    r[0] * (p[1] * q[2] - p[2] * q[1]);
  const d = det(c[0], c[1], c[2]) || 1e-12;
  return [det(f, c[1], c[2]) / d, det(c[0], f, c[2]) / d, det(c[0], c[1], f) / d];
}
