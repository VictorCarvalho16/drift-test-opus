import type { CornerDef, Pose, RoutePoint, TrackDef } from '../contracts';

/** Quanto do eixo é procurado em volta da última posição (m). */
const REACH = 25;

/** Eixo fechado da pista e a posição do carro nele. Cada consumidor tem o seu. */
export class RouteLine {
  readonly length: number;
  /** Posição do carro ao longo do eixo (m), de 0 a `length`. */
  s = 0;
  /** Distância do carro ao eixo (m): positivo = à esquerda de quem corre. */
  offset = 0;
  /** Largura útil neste ponto (m). */
  width = 0;
  private readonly n: number;
  private readonly x: Float64Array;
  private readonly z: Float64Array;
  private readonly w: Float64Array;
  /** Distância acumulada até cada ponto; o último é o comprimento. */
  private readonly at: Float64Array;
  private i = 0;
  private near = 0;

  constructor(points: readonly RoutePoint[]) {
    const n = (this.n = points.length);
    this.x = Float64Array.from(points, (p) => p.x);
    this.z = Float64Array.from(points, (p) => p.z);
    this.w = Float64Array.from(points, (p) => p.width);
    this.at = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.at[i + 1] = this.at[i] + Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]);
    }
    this.length = this.at[n];
  }

  /** Procura na pista inteira. */
  locate(x: number, z: number): void {
    this.near = Infinity;
    for (let i = 0; i < this.n; i++) this.test(i, x, z);
  }

  /** Acompanha o carro. Só procura na pista inteira quando ele está fora dela. */
  follow(x: number, z: number): void {
    const from = this.i;
    this.near = Infinity;
    this.test(from, x, z);
    for (let k = 1, d = 0; d < REACH && k < this.n; k++) {
      const i = (from + k) % this.n;
      d += this.at[i + 1] - this.at[i];
      this.test(i, x, z);
    }
    for (let k = 1, d = 0; d < REACH && k < this.n; k++) {
      const i = (from - k + this.n) % this.n;
      d += this.at[i + 1] - this.at[i];
      this.test(i, x, z);
    }
    if (this.near > this.width / 2 + 6) this.locate(x, z);
  }

  /** Quanto um ponto do mundo está à esquerda do eixo, medido na posição atual do carro (m). */
  offsetOf(x: number, z: number): number {
    const i = this.i;
    const j = (i + 1) % this.n;
    const len = this.at[i + 1] - this.at[i] || 1;
    const tx = (this.x[j] - this.x[i]) / len;
    const tz = (this.z[j] - this.z[i]) / len;
    return (x - this.x[i]) * tz - (z - this.z[i]) * tx;
  }

  /** Ponto do eixo a `s` metros, com o rumo da pista. */
  pose(s: number): Pose {
    const at = ((s % this.length) + this.length) % this.length;
    let i = 0;
    while (i < this.n - 1 && this.at[i + 1] <= at) i++;
    const j = (i + 1) % this.n;
    const f = (at - this.at[i]) / (this.at[i + 1] - this.at[i] || 1);
    const dx = this.x[j] - this.x[i];
    const dz = this.z[j] - this.z[i];
    return { x: this.x[i] + dx * f, z: this.z[i] + dz * f, heading: Math.atan2(dx, dz) };
  }

  /** Caminho mais curto de `a` até `b` no eixo fechado, com sinal (m). */
  delta(a: number, b: number): number {
    const d = b - a;
    return d - this.length * Math.round(d / this.length);
  }

  private test(i: number, x: number, z: number): void {
    const j = (i + 1) % this.n;
    const dx = this.x[j] - this.x[i];
    const dz = this.z[j] - this.z[i];
    const len = this.at[i + 1] - this.at[i];
    if (len === 0) return;
    const f = Math.min(1, Math.max(0, ((x - this.x[i]) * dx + (z - this.z[i]) * dz) / (len * len)));
    const px = x - this.x[i] - dx * f;
    const pz = z - this.z[i] - dz * f;
    const d = Math.hypot(px, pz);
    if (d >= this.near) return;
    this.near = d;
    this.i = i;
    this.s = (this.at[i] + len * f) % this.length;
    this.offset = px * dz - pz * dx >= 0 ? d : -d;
    this.width = this.w[i] + (this.w[j] - this.w[i]) * f;
  }
}

/** Zona de precisão: no terço do meio da curva, a faixa do lado de dentro. */
export interface Zone {
  corner: number;
  from: number;
  to: number;
  side: 1 | -1;
}
/** Limites da faixa de dentro, em fração da largura da pista a partir do eixo. */
export const ZONE_BAND = [0.1, 0.45] as const;

export const zonesOf = (corners: readonly CornerDef[]): Zone[] =>
  corners.map((c, corner) => ({
    corner,
    from: c.from + (c.to - c.from) / 3,
    to: c.to - (c.to - c.from) / 3,
    side: c.side === 'esquerda' ? 1 : -1,
  }));

/** O carro está dentro da faixa da zona? */
export function inZone(z: Zone, s: number, offset: number, width: number): boolean {
  const inner = (offset * z.side) / width;
  return s >= z.from && s <= z.to && inner >= ZONE_BAND[0] && inner <= ZONE_BAND[1];
}

/** Um ponto da faixa pintada: a borda perto do eixo, a de dentro da curva e a distância desde o começo (m). */
export interface LanePoint {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  s: number;
}
/** As zonas como o jogador as vê: a mesma área que `inZone` confere, para pintar na pista. */
export function lanesOf(track: TrackDef, only?: readonly number[]): LanePoint[][] {
  if (!track.route) return [];
  const route = new RouteLine(track.route);
  return zonesOf(track.corners ?? [])
    .filter((z) => !only || only.includes(z.corner))
    .map((z) => {
      const n = Math.max(2, Math.ceil(z.to - z.from));
      return Array.from({ length: n + 1 }, (_, i) => {
        const s = ((z.to - z.from) * i) / n;
        const p = route.pose(z.from + s);
        route.locate(p.x, p.z);
        // O rumo muda de repente entre dois pontos do eixo: a média deixa a borda lisa
        const h1 = route.pose(z.from + s - 1.5);
        const h2 = route.pose(z.from + s + 1.5);
        const h = Math.atan2(
          Math.sin(h1.heading) + Math.sin(h2.heading),
          Math.cos(h1.heading) + Math.cos(h2.heading),
        );
        const [a, b] = ZONE_BAND.map((k) => k * route.width * z.side);
        // Esquerda de quem corre
        const x = Math.cos(h);
        const y = -Math.sin(h);
        return { ax: p.x + x * a, az: p.z + y * a, bx: p.x + x * b, bz: p.z + y * b, s };
      });
    });
}

/** Trecho de 3 a 5 curvas ligadas, alternando o lado: usado na lição 7 e na comparação de ajustes. */
export interface Stretch {
  corners: number[];
  /** Começo e fim no eixo (m), do início da primeira curva ao fim da última. */
  from: number;
  to: number;
}
const LINK = 70;

export function linkedCorners(track: TrackDef, most = 5): Stretch | null {
  const corners = track.corners ?? [];
  if (!track.route || corners.length === 0) return null;
  let best = [0];
  for (let i = 0; i < corners.length; i++) {
    const run = [i];
    for (let j = i + 1; j < corners.length && run.length < most; j++) {
      const a = corners[j - 1];
      const b = corners[j];
      if (a.side === b.side || b.from - a.to > LINK) break;
      run.push(j);
    }
    if (run.length > best.length) best = run;
  }
  // Sem três curvas alternadas seguidas, usa as três primeiras
  if (best.length < 3) best = corners.slice(0, 3).map((_, i) => i);
  return { corners: best, from: corners[best[0]].from, to: corners[best[best.length - 1]].to };
}

/** As cinco referências de uma curva, na ordem em que o carro passa por elas. */
export const SECTORS = ['entrada', 'por fora', 'por dentro', 'troca de lado', 'saída'] as const;

export interface SectorMark {
  number: number;
  x: number;
  z: number;
  heading: number;
}
/** Espaço depois da curva onde ficam a troca de lado e a saída (m). */
export function exitSpan(corners: readonly CornerDef[], i: number): number {
  const next = corners[i + 1];
  return next ? Math.min(40, Math.max(10, next.from - corners[i].to)) : 30;
}
export function sectorMarks(track: TrackDef, i: number): SectorMark[] {
  const corner = track.corners?.[i];
  if (!track.route || !corner) return [];
  const route = new RouteLine(track.route);
  const length = corner.to - corner.from;
  const span = exitSpan(track.corners!, i);
  const inner = corner.side === 'esquerda' ? 1 : -1;
  // Posição ao longo do eixo e, em fração da largura, quanto para dentro da curva
  const spots = [
    [corner.from, -0.2],
    [corner.from + length / 5, -0.3],
    [corner.from + length / 2, 0.28],
    [corner.to + span * 0.2, 0],
    [corner.to + span * 0.8, -0.1],
  ];
  return spots.map(([s, aside], n) => {
    const p = route.pose(s);
    route.locate(p.x, p.z);
    const out = aside * route.width * inner;
    return {
      number: n + 1,
      x: p.x + Math.cos(p.heading) * out,
      z: p.z - Math.sin(p.heading) * out,
      heading: p.heading,
    };
  });
}
