import * as T from 'three/webgpu';
import {
  abs,
  attribute,
  clamp,
  color,
  float,
  floor,
  fract,
  fwidth,
  hash,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalView,
  positionWorld,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
} from 'three/tsl';
import type { BoxDef } from '../contracts';
import type { Building, Family } from './farol';
import { frame, Mesher, seeded, type Point } from './kit';
import { SECTORS, type Sector } from './sectors';
import { passes, streetLit, type Float, type Stage } from './stage';
import { bent, lampRelief, onWall } from './surface';

/** Atributos lidos pelo material único das fachadas. */
const SIZES = { cell: 2, win: 4, tone: 3, trim: 3, look: 4, cool: 1 };
const NO_WINDOW = [9, 9, 9, 9];

interface Pattern {
  /** Largura do módulo (m) e a janela dentro dele, em fração. */
  module: number;
  win: [number, number, number, number];
  shutters: number;
}
const UPPER: Record<Family, { front: Pattern; side: Pattern }> = {
  sobrado: {
    front: { module: 2.5, win: [0.31, 0.69, 0.1, 0.7], shutters: 1 },
    side: { module: 3.4, win: [0.36, 0.64, 0.2, 0.68], shutters: 1 },
  },
  comercio: {
    front: { module: 3.1, win: [0.05, 0.95, 0.3, 0.84], shutters: 0 },
    side: { module: 3.6, win: [0.3, 0.7, 0.35, 0.78], shutters: 0 },
  },
  apartamentos: {
    front: { module: 3.4, win: [0.16, 0.84, 0.04, 0.76], shutters: 0 },
    side: { module: 3.8, win: [0.33, 0.67, 0.36, 0.76], shutters: 0 },
  },
};
const STREET: Record<Family, Pattern> = {
  sobrado: { module: 2.5, win: [0.24, 0.76, 0, 0.76], shutters: 0 },
  comercio: { module: 4.2, win: [0.05, 0.95, 0.03, 0.76], shutters: 0 },
  apartamentos: { module: 4.4, win: [0.12, 0.88, 0.02, 0.72], shutters: 0 },
};
const rgb = (hex: string, k = 1): number[] => new T.Color(hex).multiplyScalar(k).toArray();

export interface Shell extends BoxDef {
  family: Family;
  seed: number;
  front: 1 | -1;
  sector: Sector;
}

/** Altura do térreo (m). */
export const groundFloor = (family: Family): number => (family === 'sobrado' ? 3.9 : 4.1);

/** Um prédio: paredes com janelas desenhadas no material e ornamentos em geometria. */
function raise(m: Mesher, b: Shell, detail: number): void {
  const rnd = seeded(1 + Math.floor(b.seed * 1e6));
  const pick = (list: string[]): string => list[Math.floor(rnd() * list.length)];
  const { family } = b;
  const style = SECTORS[b.sector];
  const cool = [style.cool];
  const base = pick(style.tones[family]);
  const tone = rgb(base);
  const trim = rgb(pick(style.trims));
  const to = frame(b.x, b.z, b.heading);
  const ground = groundFloor(family);
  const floorHeight = family === 'sobrado' ? 3.9 : 3.3;
  const floors = Math.max(1, Math.round((b.h - 1 - floorHeight) / floorHeight));
  const top = ground + floors * floorHeight;
  const hw = b.w / 2;
  const hd = b.d / 2;
  const plain = (t: number[] = trim, seed = b.seed): Record<string, number[]> => ({
    cell: [0, 0],
    win: NO_WINDOW,
    tone: t,
    trim,
    look: [seed, 0, 0, 0],
    cool,
  });
  /** `along` é o sentido da esquerda para a direita de quem olha a face. */
  const wall = (
    from: [number, number],
    along: [number, number],
    width: number,
    y: [number, number],
    rows: number,
    p: Pattern,
    lit: number,
    shop: number,
  ): void => {
    const n = Math.max(1, Math.round(width / p.module));
    const q = (u: number, h: number): Point => to(from[0] + along[0] * u, h, from[1] + along[1] * u);
    m.quad([q(0, y[0]), q(width, y[0]), q(width, y[1]), q(0, y[1])], {
      cell: [0, 0, n, 0, n, rows, 0, rows],
      win: p.win,
      tone,
      trim,
      look: [b.seed, lit, p.shutters, shop],
      cool,
    });
  };
  const f = b.front;
  const lit = family === 'comercio' ? 0.3 : 0.42;
  const faces: [[number, number], [number, number], number, 'front' | 'side' | 'back'][] = [
    [[hw, hd], [0, -1], b.d, f === 1 ? 'front' : 'back'],
    [[-hw, -hd], [0, 1], b.d, f === -1 ? 'front' : 'back'],
    [[-hw, hd], [1, 0], b.w, 'side'],
    [[hw, -hd], [-1, 0], b.w, 'side'],
  ];
  for (const [from, along, width, kind] of faces) {
    const up = UPPER[family][kind === 'front' ? 'front' : 'side'];
    wall(from, along, width, [ground, top], floors, up, lit, 0);
    if (kind === 'front') wall(from, along, width, [0, ground], 1, STREET[family], 0.6, 1);
    else wall(from, along, width, [0, ground], 1, up, lit, 0);
  }
  if (family !== 'sobrado' || detail < 0.5)
    m.quad([to(-hw, top, hd), to(hw, top, hd), to(hw, top, -hd), to(-hw, top, -hd)], plain(rgb('#6d6a66')));

  const face = hw * f;
  const span = (a: number, c: number): [number, number] =>
    f === 1 ? [face + a, face + c] : [face - c, face - a];
  // Remate do alto, em toda a volta
  const lip = family === 'sobrado' ? 0.35 : 0.12;
  m.box(to, [-hw - lip, hw + lip], [top - 0.25, top + 0.12], [-hd, hd], plain());
  if (family === 'sobrado') {
    m.box(to, span(0, 0.12), [ground - 0.28, ground + 0.02], [-hd, hd], plain());
    m.box(to, span(0, 0.08), [0, 0.7], [-hd, hd], plain(rgb('#8b8378')));
    // Telhado de duas águas com cumeeira paralela à rua
    const tile = plain(rgb('#9a5138', 0.9 + rnd() * 0.25));
    const y0 = top + 0.12;
    const y1 = y0 + hw * 0.52;
    const e = hw + 0.5;
    m.quad([to(e, y0, hd), to(e, y0, -hd), to(0, y1, -hd), to(0, y1, hd)], tile);
    m.quad([to(-e, y0, -hd), to(-e, y0, hd), to(0, y1, hd), to(0, y1, -hd)], tile);
    const gable = plain(tone);
    m.quad([to(-hw, y0, hd), to(hw, y0, hd), to(0, y1, hd), to(0, y1, hd)], gable);
    m.quad([to(hw, y0, -hd), to(-hw, y0, -hd), to(0, y1, -hd), to(0, y1, -hd)], gable);
    if (detail > 0.5 && floors > 0) {
      // Sacada central com guarda-corpo
      const half = Math.min(hd - 0.6, 1.9);
      m.box(to, span(0, 0.85), [ground - 0.12, ground + 0.06], [-half, half], plain());
      m.box(to, span(0.78, 0.84), [ground + 0.85, ground + 0.95], [-half, half], plain(rgb('#26292b')));
      for (let z = -half; z <= half + 0.01; z += (half * 2) / 12)
        m.box(to, span(0.79, 0.83), [ground, ground + 0.88], [z - 0.02, z + 0.02], plain(rgb('#26292b')));
    }
  } else if (family === 'comercio') {
    // Marquise sobre a loja (ou o toldo, que é pano e fica em `seafront.ts`) e platibanda
    if (!style.awning || detail < 0.5)
      m.box(to, span(0, 1.5), [ground - 0.32, ground - 0.02], [-hd, hd], plain(rgb(base, 0.7)));
    m.box(to, span(-0.25, 0.1), [top, top + 1], [-hd, hd], plain(tone));
    if (detail > 0.5)
      for (let z = -hd + 0.2; z < hd; z += b.d / Math.max(2, Math.round(b.d / 6.2)))
        m.box(to, span(0, 0.28), [ground, top + 1], [z - 0.17, z + 0.17], plain());
  } else {
    const n = Math.round(b.d / UPPER.apartamentos.front.module);
    const w = b.d / n;
    const solid = rnd() < 0.5;
    for (let r = 0; r < floors && detail > 0.5; r++)
      for (let i = 0; i < n; i += 1) {
        if (n > 3 && i === Math.floor(n / 2) && n % 2 === 1) continue;
        const z: [number, number] = [-hd + i * w + 0.2, -hd + (i + 1) * w - 0.2];
        const y = ground + r * floorHeight;
        m.box(to, span(0, 1.15), [y - 0.14, y + 0.02], z, plain());
        m.box(to, span(1.07, 1.15), [y, y + (solid ? 1 : 0.95)], z, plain(solid ? tone : rgb('#51606a')));
      }
    m.box(to, span(0, 1.4), [ground - 0.4, ground - 0.15], [-hd * 0.5, hd * 0.5], plain());
    m.box(to, [-1.6, 1.6], [top, top + 2.6], [-2.2, 2.2], plain(rgb(base, 0.85)));
  }
  if (detail > 0.5 && family !== 'sobrado')
    for (let i = 0; i < 3; i++) {
      const x = (rnd() - 0.5) * b.w * 0.6;
      const z = (rnd() - 0.5) * b.d * 0.7;
      m.box(to, [x - 0.5, x + 0.5], [top, top + 0.9], [z - 0.4, z + 0.4], plain(rgb('#a7aaa8')));
    }
}

function facadeMaterial(stage: Stage): T.MeshStandardNodeMaterial {
  const m = new T.MeshStandardNodeMaterial();
  const cell = attribute<'vec2'>('cell', 'vec2');
  const win = attribute<'vec4'>('win', 'vec4');
  const tone = attribute<'vec3'>('tone', 'vec3');
  const trim = attribute<'vec3'>('trim', 'vec3');
  const look = attribute<'vec4'>('look', 'vec4');
  const f = fract(cell);
  const id = floor(cell);
  const w = min(fwidth(cell).add(0.002), vec2(0.5, 0.5));
  const inside = (x: Float, a: Float, b: Float, s: Float): Float =>
    smoothstep(a.sub(s), a.add(s), x).mul(smoothstep(b.add(s), b.sub(s), x));
  const key = id.x.mul(17.3).add(id.y.mul(91.7)).add(look.x.mul(977));
  const h1 = hash(key.add(50));
  const h2 = hash(key.add(5050));
  const pane = inside(f.x, win.x, win.y, w.x).mul(inside(f.y, win.z, win.w, w.y));
  const frameBox = inside(f.x, win.x.sub(0.035), win.y.add(0.035), w.x).mul(
    inside(f.y, win.z.sub(0.03), win.w.add(0.03), w.y),
  );
  const rel = f.sub(win.xz).div(max(win.yw.sub(win.xz), vec2(0.01, 0.01)));
  const bars = max(
    smoothstep(0.035, 0.02, abs(rel.x.sub(0.5))),
    smoothstep(0.03, 0.015, abs(rel.y.sub(0.68))),
  ).mul(smoothstep(0.12, 0.03, w.x));

  // Parede: mancha de chuva, base suja e reboco irregular
  const p = positionWorld;
  const run = p.x.add(p.z);
  const stain = mx_fractal_noise_float(vec2(run.mul(0.7), p.y.mul(0.16)), 3);
  const skin = onWall(stage, 'plaster');
  const grain = skin.tone.sub(1);
  // Remates e grades usam este material, mas não envelhecem como a parede
  const isWall = step(win.x, 2);
  // A sujeira da base sobe em altura irregular
  const dirt = smoothstep(1.9, 0, p.y.add(stain.mul(1.1)))
    .mul(0.38)
    .add(smoothstep(0, 0.8, stain).mul(0.3));
  // Escorrido embaixo do peitoril, mais forte logo abaixo dele
  const streak = smoothstep(0.05, 0.55, mx_noise_float(vec2(run.mul(5.5), p.y.mul(0.22))));
  const drip = inside(f.x, win.x.sub(0.02), win.y.add(0.02), w.x)
    .mul(smoothstep(win.z.sub(0.42), win.z.sub(0.02), f.y))
    .mul(step(f.y, win.z))
    .mul(streak)
    .mul(0.42);
  let c = tone.mul(float(1).sub(dirt)).mul(drip.mul(isWall).oneMinus());
  // Tinta descascada: a mancha é sorteada, e a foto recorta a beira. Cada prédio está mais ou menos gasto
  const age = hash(look.x.mul(4096).add(11)).mul(0.3);
  const wear = mx_fractal_noise_float(vec2(run.mul(0.5), p.y.mul(0.85)).add(look.x.mul(50)), 3)
    .add(smoothstep(2.6, 0, p.y).mul(0.16))
    .add(age)
    .sub(0.56);
  const peel = wear.add(clamp(grain, -0.6, 0.6).mul(0.45));
  // Medida sem o grão e com teto: senão a quantidade de desgaste mudaria com a resolução
  const soft = min(fwidth(wear), 0.06).add(0.03);
  const bald = smoothstep(soft.negate(), soft, peel).mul(isWall);
  const lip = smoothstep(soft.add(0.03), soft.mul(0.5), abs(peel)).mul(isWall);
  c = mix(c, mix(color('#80756a'), tone, 0.18), bald.mul(0.75));
  c = c.mul(lip.mul(0.18).oneMinus());
  const slats = sin(f.y.mul(170))
    .mul(0.12)
    .mul(smoothstep(0.02, 0.004, w.y))
    .add(0.88);
  const leaf = win.y.sub(win.x).mul(0.44);
  const shutter = max(
    inside(f.x, win.x.sub(leaf), win.x.sub(0.03), w.x),
    inside(f.x, win.y.add(0.03), win.y.add(leaf), w.x),
  )
    .mul(inside(f.y, win.z, win.w, w.y))
    .mul(look.z);
  c = mix(c, trim.mul(slats).mul(0.75), shutter);
  c = mix(c, trim, frameBox);

  // Reboco: só na parede. Remates e venezianas levam menos
  const bare = max(frameBox, shutter).mul(0.7).oneMinus();
  c = c.mul(mix(float(1), skin.tone, bare));
  const tilt = skin.tilt.mul(bare.mul(pane.oneMinus()));

  // Vidro, cortina e, no térreo, porta de enrolar
  const curtain = step(h2, 0.4).mul(smoothstep(0.1, 0.35, abs(rel.x.sub(0.5))));
  let glass = mix(color('#121a21'), color('#33424d'), rel.y);
  glass = mix(glass, color('#8d8372'), curtain.mul(0.55));
  glass = mix(glass, trim.mul(0.8), bars);
  glass = glass.mul(smoothstep(1.02, 0.8, rel.y).mul(0.55).add(0.45));
  const closed = step(0.52, h2).mul(look.w);
  const ribs = sin(p.y.mul(46)).mul(0.14).add(0.8);
  const roller = mix(color('#77807f'), trim, 0.35).mul(ribs);
  c = mix(c, mix(glass, roller, closed), pane);
  // Sombra do vão no alto e na lateral
  m.normalNode = bent(normalView, tilt);
  m.roughnessNode = mix(
    skin.rough.add(0.88),
    mix(float(0.14), float(0.55), closed),
    pane.mul(bars.oneMinus()),
  );

  if (stage.night) {
    const on = step(look.y.oneMinus(), h1).mul(closed.oneMinus()).mul(pane).mul(bars.oneMinus());
    const tint = mix(
      vec3(1, 0.62, 0.3),
      vec3(0.62, 0.82, 1),
      step(hash(key.add(900)), attribute<'float'>('cool', 'float')),
    );
    const inner = smoothstep(-0.2, 1, rel.y).mul(0.7).add(0.25);
    const power = mix(float(0.75), float(1.5), look.w).mul(curtain.mul(-0.45).add(1));
    streetLit(m, c, stage, tint.mul(on).mul(inner).mul(power).mul(h2.mul(0.6).add(0.55)), lampRelief(tilt));
  } else streetLit(m, c, stage);
  return m;
}

const SLICES = 8;
/** Prédios da rua e do fundo, em malhas por fatia para o descarte fora da tela funcionar. */
export function createBuildings(
  street: Building[],
  backdrop: Shell[],
  stage: Stage,
  center: { x: number; z: number },
): T.Group {
  const g = new T.Group();
  const material = facadeMaterial(stage);
  const near = Array.from({ length: SLICES }, () => new Mesher(SIZES));
  const far = Array.from({ length: SLICES }, () => new Mesher(SIZES));
  const slice = (b: BoxDef): number =>
    Math.floor(((Math.atan2(b.z - center.z, b.x - center.x) / Math.PI + 1) / 2) * SLICES) % SLICES;
  for (const b of street) raise(near[slice(b)], b, stage.quality === 'baixo' ? 0.4 : 1);
  for (const b of backdrop) raise(far[slice(b)], b, 0);
  for (const m of near)
    if (!m.empty) g.add(passes(new T.Mesh(m.build(), material), { shadow: true, reflection: true }));
  for (const m of far) if (!m.empty) g.add(passes(new T.Mesh(m.build(), material), { shadow: true }));
  return g;
}
