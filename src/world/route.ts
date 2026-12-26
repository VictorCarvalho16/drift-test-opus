import type { CornerDef, RoutePoint } from '../contracts';

/** Vértice do traçado: a esquina é arredondada com raio `r` no eixo. */
export interface Bend {
  name: string;
  x: number;
  z: number;
  r: number;
  width: number;
}
/** Ponto do eixo com o que o cenário precisa: distância, direção e curvatura (positiva = esquerda). */
export interface AxisPoint extends RoutePoint {
  s: number;
  heading: number;
  curve: number;
}
export interface Axis {
  points: AxisPoint[];
  corners: CornerDef[];
  length: number;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Liga os vértices com retas e arcos. O ponto 0 fica na reta que sai do primeiro vértice, a `lead` metros dele. */
export function buildAxis(bends: Bend[], lead: number, spacing: number): Axis {
  const n = bends.length;
  const legs = bends.map((b, i) => {
    const c = bends[(i + 1) % n];
    return { heading: Math.atan2(c.x - b.x, c.z - b.z), length: Math.hypot(c.x - b.x, c.z - b.z) };
  });
  const arcs = bends.map((b, i) => {
    const turn = wrap(legs[i].heading - legs[(i + n - 1) % n].heading);
    return { turn, cut: b.r * Math.tan(Math.abs(turn) / 2) };
  });
  const points: AxisPoint[] = [];
  const marks: { from: number; to: number }[] = bends.map(() => ({ from: 0, to: 0 }));
  const push = (x: number, z: number, width: number, heading: number, curve: number): void => {
    const p = points[points.length - 1];
    const s = p ? p.s + Math.hypot(x - p.x, z - p.z) : 0;
    points.push({ x, z, width, s, heading: wrap(heading), curve });
  };
  const straight = (i: number, from: number, to: number, close: boolean): void => {
    const b = bends[i];
    const next = bends[(i + 1) % n];
    const { heading, length } = legs[i];
    const start = arcs[i].cut;
    const end = length - arcs[(i + 1) % n].cut;
    const steps = Math.max(1, Math.round((to - from) / spacing));
    for (let k = 0; k < steps + (close ? 0 : 1); k++) {
      const d = from + ((to - from) * k) / steps;
      const w = b.width + (next.width - b.width) * Math.min(1, Math.max(0, (d - start) / (end - start)));
      push(b.x + Math.sin(heading) * d, b.z + Math.cos(heading) * d, w, heading, 0);
    }
  };
  const first = arcs[0].cut + lead;
  for (let j = 0; j < n; j++) {
    const i = (j + 1) % n;
    straight(j, j === 0 ? first : arcs[j].cut, legs[j].length - arcs[i].cut, true);
    const { turn, cut } = arcs[i];
    const { r, width } = bends[i];
    const h0 = legs[j].heading;
    const side = Math.sign(turn);
    const x0 = bends[i].x - Math.sin(h0) * cut;
    const z0 = bends[i].z - Math.cos(h0) * cut;
    const cx = x0 + Math.cos(h0) * side * r;
    const cz = z0 - Math.sin(h0) * side * r;
    const steps = Math.ceil((Math.abs(turn) * r) / (spacing * 0.8));
    for (let k = 0; k < steps; k++) {
      const h = h0 + (turn * k) / steps;
      push(cx - Math.cos(h) * side * r, cz + Math.sin(h) * side * r, width, h, side / r);
      if (k === 0) marks[i].from = points[points.length - 1].s;
    }
    marks[i].to = -1;
  }
  straight(0, arcs[0].cut, first, true);
  const last = points[points.length - 1];
  const length = last.s + Math.hypot(points[0].x - last.x, points[0].z - last.z);
  // A curva termina no primeiro ponto depois do arco
  bends.forEach((_, i) => {
    let k = points.findIndex((p) => p.s === marks[i].from);
    while (points[k].curve !== 0 && k < points.length - 1) k++;
    marks[i].to = points[k].s;
  });
  const corners = bends
    .map((b, i): CornerDef => {
      const { from, to } = marks[i];
      return { name: b.name, from, to, side: arcs[i].turn > 0 ? 'esquerda' : 'direita' };
    })
    .sort((a, b) => a.from - b.from);
  return { points, corners, length };
}

/** Ponto deslocado para o lado: positivo = esquerda de quem corre. */
export const sideways = (p: AxisPoint, d: number): { x: number; z: number } => ({
  x: p.x + Math.cos(p.heading) * d,
  z: p.z - Math.sin(p.heading) * d,
});

/** Posição e direção a `s` metros da largada. */
export function at(axis: Axis, s: number): AxisPoint {
  const { points, length } = axis;
  const d = ((s % length) + length) % length;
  let k = 0;
  while (k < points.length - 1 && points[k + 1].s <= d) k++;
  const a = points[k];
  const b = points[(k + 1) % points.length];
  const t = (d - a.s) / ((k + 1 < points.length ? b.s : length) - a.s);
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    width: a.width + (b.width - a.width) * t,
    s: d,
    heading: wrap(a.heading + wrap(b.heading - a.heading) * t),
    curve: a.curve,
  };
}
