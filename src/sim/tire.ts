import { clamp, type Weather } from '../contracts';

/**
 * Pneu: Magic Formula normalizada (pico 1 em ρ = 1), derivada de quatro grandezas legíveis.
 * docs/PHYSICS_SPEC.md, seção 3. Valores de atrito dos compostos 1 e 3 são hipóteses.
 */
export interface AxisCurve {
  /** Atrito no pico. */
  mu: number;
  /** Deslizamento no pico. */
  peakSlip: number;
  b: number;
  c: number;
  e: number;
}
export interface TireSpec {
  long: AxisCurve;
  lat: AxisCurve;
}

/** `stiffness` = rigidez/carga; `floor` = atrito deslizando / atrito no pico. */
export function makeCurve(mu: number, peakSlip: number, stiffness: number, floor: number): AxisCurve {
  const c = 2 - (2 / Math.PI) * Math.asin(floor);
  const b = (stiffness * peakSlip) / (mu * c);
  const e = Math.min(1, (b - Math.tan(Math.PI / (2 * c))) / (b - Math.atan(b)));
  return { mu, peakSlip, b, c, e };
}

export function curve(a: AxisCurve, rho: number): number {
  const x = a.b * rho;
  return Math.sin(a.c * Math.atan(x - a.e * (x - Math.atan(x))));
}

export const COMPOUNDS: Record<1 | 2 | 3, TireSpec> = {
  1: { long: makeCurve(1.0, 0.15, 20, 0.75), lat: makeCurve(0.95, 0.19, 16, 0.85) },
  2: { long: makeCurve(1.15, 0.15, 22, 0.75), lat: makeCurve(1.05, 0.186, 17.5, 0.83) },
  3: { long: makeCurve(1.3, 0.13, 27, 0.75), lat: makeCurve(1.2, 0.16, 22, 0.82) },
};

/** Atrito lateral de docs/discovery/setup-and-teaching.md, 1.1, item 13: na água, o pneu mais macio perde mais. */
const WET: Record<1 | 2 | 3, TireSpec> = {
  1: { long: makeCurve(0.65, 0.12, 18, 0.72), lat: makeCurve(0.62, 0.155, 14.5, 0.8) },
  2: { long: makeCurve(0.62, 0.12, 20, 0.7), lat: makeCurve(0.57, 0.15, 16, 0.78) },
  3: { long: makeCurve(0.52, 0.11, 24, 0.68), lat: makeCurve(0.48, 0.135, 20, 0.76) },
};

/**
 * Pressão a frio e atrito: quase plano. Na máquina, de 33 a 41 psi o pico lateral varia menos de 1% a 4 kN
 * (docs/PHYSICS_SPEC.md, 3.1). O ponto ótimo e a queda fora dessa faixa são hipóteses.
 */
export const PRESSURE_OPTIMUM = 32;
const PRESSURE_GRIP = 0.0001;
export const pressureGrip = (psi: number): number => 1 - PRESSURE_GRIP * (psi - PRESSURE_OPTIMUM) ** 2;

/** Pneu pronto para uma roda: composto, piso e o efeito da pressão no atrito. */
export function buildTire(compound: 1 | 2 | 3, weather: Weather, psi: number): TireSpec {
  const t = (weather === 'molhado' ? WET : COMPOUNDS)[compound];
  const grip = pressureGrip(psi);
  const adjust = (a: AxisCurve): AxisCurve => ({ ...a, mu: a.mu * grip });
  return { long: adjust(t.long), lat: adjust(t.lat) };
}

const NOMINAL_LOAD = 3900;
const loadSensitivity =
  (k: number) =>
  (load: number): number =>
    Math.max(0.6, 1 - k * (load / NOMINAL_LOAD - 1));
/** Quanto o atrito cai (ou sobe) conforme a carga se afasta da nominal, de lado e de frente. */
export const loadFactor = loadSensitivity(0.16);
export const loadFactorLong = loadSensitivity(0.14);

/**
 * Multiplica o deslizamento lateral do pico conforme a carga e a pressão, medido em máquina (PHYSICS_SPEC, 3.1).
 * Com mais carga o pico chega mais tarde. Com mais pressão também, em carro leve: a área de contato encolhe;
 * só perto de 10 kN a carcaça mais firme inverte o efeito. Abaixo de 28 psi não há medida, e o valor para ali.
 */
export function lateralPeakScale(load: number, psi: number): number {
  const x = clamp(load, 0, 10000) / 2000 - 2;
  const perPsi = -0.019 + 0.0036 * (clamp(load, 2000, 10000) / 1000 - 4);
  return (1 + 0.0425 * x + 0.0275 * x * x) / (1 + perPsi * (clamp(psi, 28, 45) - PRESSURE_OPTIMUM));
}

/** Simplificação: parábola com máximo quando a roda se inclina 2,5° para o lado da força. */
export const CAMBER_OPTIMUM = (2.5 * Math.PI) / 180;
const CAMBER_LAT = 0.0022 * (180 / Math.PI) ** 2;
const CAMBER_LONG = 0.0012 * (180 / Math.PI) ** 2;
/** `towardForce`: inclinação para o lado da força lateral (rad). */
export const camberLatFactor = (towardForce: number): number =>
  Math.max(0.6, 1 - CAMBER_LAT * (towardForce - CAMBER_OPTIMUM) ** 2);
export const camberLongFactor = (lean: number): number => Math.max(0.6, 1 - CAMBER_LONG * lean * lean);

export interface TireForce {
  fx: number;
  fy: number;
  /** Deslizamento combinado; 1 = pico. */
  rho: number;
  /** Fração do limite de aderência. */
  use: number;
}

/**
 * Força no plano de contato. `sx` e `sy` são os deslizamentos (positivos geram força positiva).
 * Até o pico a direção segue a elipse; escorregando, a força se opõe ao movimento real da borracha.
 * `latPeak` é o deslizamento lateral do pico nesta carga e pressão.
 */
export function tireForce(
  t: TireSpec,
  sx: number,
  sy: number,
  limitX: number,
  limitY: number,
  out: TireForce,
  latPeak = t.lat.peakSlip,
): void {
  const kx = sx / t.long.peakSlip;
  const ky = sy / latPeak;
  const rho = Math.hypot(kx, ky);
  if (rho < 1e-9) {
    out.fx = out.fy = out.rho = out.use = 0;
    return;
  }
  const mix = Math.min(1, Math.max(0, (rho - 1) / 2));
  const slip = Math.hypot(sx, sy);
  let ex = (kx / rho) * (1 - mix) + (sx / slip) * mix;
  let ey = (ky / rho) * (1 - mix) + (sy / slip) * mix;
  const n = Math.hypot(ex, ey);
  ex /= n;
  ey /= n;
  const cx = curve(t.long, rho) * ex;
  const cy = curve(t.lat, rho) * ey;
  out.fx = limitX * cx;
  out.fy = limitY * cy;
  out.rho = rho;
  out.use = Math.min(1, Math.hypot(cx, cy));
}
