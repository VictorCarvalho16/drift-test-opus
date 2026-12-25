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

const NOMINAL_LOAD = 3900;
const LOAD_SENSITIVITY = 0.17;
/** Quanto o atrito cai (ou sobe) conforme a carga se afasta da nominal. */
export const loadFactor = (load: number): number =>
  Math.max(0.6, 1 - LOAD_SENSITIVITY * (load / NOMINAL_LOAD - 1));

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
 */
export function tireForce(
  t: TireSpec,
  sx: number,
  sy: number,
  limitX: number,
  limitY: number,
  out: TireForce,
): void {
  const kx = sx / t.long.peakSlip;
  const ky = sy / t.lat.peakSlip;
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
