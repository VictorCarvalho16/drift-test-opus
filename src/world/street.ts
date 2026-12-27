import * as T from 'three/webgpu';
import {
  abs,
  attribute,
  color,
  exp,
  float,
  floor,
  fract,
  fwidth,
  hash,
  length,
  max,
  min,
  mix,
  mod,
  mx_fractal_noise_float,
  mx_noise_float,
  normalView,
  positionWorld,
  sin,
  smoothstep,
  step,
  vec2,
} from 'three/tsl';
import { AXIS, BARRIER, BARRIERS, COAST, KERB, LIGHTHOUSE, SIDEWALK } from './farol';
import { frame, Mesher, type Point } from './kit';
import { line, pave } from './paving';
import { sideways, type AxisPoint } from './route';
import { passes, streetLit, type Float, type Stage } from './stage';
import { asphalt, bent, lampRelief, onWall } from './surface';

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 dentro de curva, caindo a 0 em 12 m. */
const inCorner = (s: number): number => {
  let d = Infinity;
  for (const c of AXIS.corners) {
    const out = Math.max(c.from - s, s - c.to, 0);
    d = Math.min(d, out, AXIS.length - out);
  }
  return 1 - smooth(0, 12, d);
};
/** Curvatura média em volta do ponto, para a linha de borracha entrar e sair da curva aos poucos. */
const softCurve = (i: number): number => {
  const n = AXIS.points.length;
  let sum = 0;
  for (let k = -6; k <= 6; k++) sum += AXIS.points[(i + k + n) % n].curve;
  return sum / 13;
};

/** Pontos do eixo com o primeiro repetido no fim, já com a distância total. */
const closed = (): { p: AxisPoint; i: number }[] => [
  ...AXIS.points.map((p, i) => ({ p, i })),
  { p: { ...AXIS.points[0], s: AXIS.length }, i: 0 },
];

/** Faixa que acompanha o eixo entre dois afastamentos laterais. */
function ribbon(
  from: (p: AxisPoint) => number,
  to: (p: AxisPoint) => number,
  y: number,
  cols: number,
): T.BufferGeometry {
  const pos: number[] = [];
  const street: number[] = [];
  const racing: number[] = [];
  const index: number[] = [];
  const rows = closed();
  rows.forEach(({ p, i }, r) => {
    const a = from(p);
    const b = to(p);
    for (let c = 0; c <= cols; c++) {
      const lat = a + ((b - a) * c) / cols;
      const q = sideways(p, lat);
      pos.push(q.x, y, q.z);
      street.push(p.s, lat, p.width / 2, inCorner(p.s));
      racing.push(softCurve(i) * 60);
      if (r && c) {
        const k = r * (cols + 1) + c;
        const u = k - cols - 1;
        index.push(u - 1, k, u, u - 1, k - 1, k);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      pos.map((_, k) => (k % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('street', new T.Float32BufferAttribute(street, 4));
  g.setAttribute('racing', new T.Float32BufferAttribute(racing, 1));
  g.setIndex(index);
  return g;
}

/** Faixas de pedestre, em metros a partir da largada. */
const CROSSINGS = [66, 244, 414, 610, 744];

function road(stage: Stage): T.Mesh {
  const st = attribute<'vec4'>('street', 'vec4');
  const racing = attribute<'float'>('racing', 'float');
  const s = st.x;
  const lat = st.y;
  const half = st.z;
  const bend = st.w;
  const p = positionWorld.xz;
  const skin = asphalt(stage);
  const blotch = mx_fractal_noise_float(p.mul(0.12), 3);
  const fine = mx_fractal_noise_float(p.mul(0.9), 2);

  let c = mix(color('#3f4145'), color('#56585b'), smoothstep(-0.5, 0.6, blotch));
  c = c.mul(fine.mul(0.14).add(1));
  // Remendos retangulares de asfalto novo, com a emenda selada
  const block = vec2(s.div(9), lat.add(20).div(3.1));
  const id = floor(block);
  const chosen = step(0.84, hash(id.x.add(id.y.mul(131)).add(70)));
  const inner = abs(fract(block).sub(0.5)).sub(vec2(0.44, 0.42));
  const patch = smoothstep(0.012, -0.012, max(inner.x, inner.y)).mul(chosen);
  const seal = smoothstep(0.02, 0.006, abs(max(inner.x, inner.y))).mul(chosen);
  c = mix(c, color('#2c2d30'), patch.mul(0.5));
  c = mix(c, color('#19191b'), seal.mul(0.7));
  // Juntas de concretagem a cada 14 m e trincas seladas com piche, em trechos soltos
  const joint = line(mod(s, 14).sub(7), 0.018);
  const cracked = smoothstep(0.05, 0.4, mx_noise_float(p.mul(0.06).add(23)));
  const crack = line(mx_noise_float(p.mul(0.42).add(fine.mul(0.35))), 0.012).mul(cracked);
  c = mix(c, color('#1d1d1f'), max(joint.mul(0.45), crack.mul(0.6)).mul(patch.oneMinus()));
  // Bueiros no meio da faixa, um a cada 37 m
  const lid = vec2(mod(s.add(11), 37).sub(18.5), lat.sub(2.1));
  const lidD = length(lid);
  const cover = smoothstep(0.37, 0.34, lidD);
  const rings = sin(lidD.mul(75)).mul(0.25).add(0.75);
  c = mix(c, color('#3c3a38').mul(rings), cover);

  // Borracha: linha de corrida nas curvas, com riscos ao longo dela
  const center = racing.mul(half).mul(0.42);
  const off = lat.sub(center);
  const streak = mx_noise_float(vec2(lat.mul(3.2), s.mul(0.06)))
    .mul(0.5)
    .add(0.5);
  const rubber = exp(off.mul(off).mul(-0.11))
    .mul(bend.mul(0.75).add(0.12))
    .mul(smoothstep(0.2, 0.8, streak));
  c = mix(c, color('#191819'), rubber.mul(0.75));

  // Pintura gasta: bordas, eixo tracejado, faixas de pedestre e grelha da largada
  const worn = smoothstep(-0.6, 0.05, mx_fractal_noise_float(p.mul(1.7), 3))
    .mul(0.6)
    .add(0.3);
  const paint = color('#e9e2d0');
  const crossing = CROSSINGS.map((k) => smoothstep(1.75, 1.7, abs(s.sub(k)))).reduce((a, b) => max(a, b));
  const edge = line(abs(lat).sub(half.sub(0.3)), 0.07);
  const dash = line(lat, 0.07)
    .mul(step(0.5, fract(s.div(8))))
    .mul(bend.oneMinus())
    .mul(crossing.oneMinus());
  const zebra = crossing
    .mul(smoothstep(0.02, -0.02, abs(fract(lat.div(1.1)).sub(0.5)).sub(0.25)))
    .mul(step(abs(lat), half.sub(0.7)));
  const checks = mod(
    floor(lat.div(0.5))
      .add(floor(s.sub(3.2).div(0.5)))
      .add(200),
    2,
  );
  const start = step(abs(s.sub(3.7)), 0.5).mul(step(abs(lat), half));
  const side = lat.add(half);
  const box = max(
    line(s.sub(2.55), 0.06).mul(step(abs(lat), 1.35)),
    line(abs(lat).sub(1.35), 0.06).mul(step(0.6, s)).mul(step(s, 2.6)),
  );
  c = mix(c, paint, max(edge, max(dash, max(zebra, box))).mul(worn));
  c = mix(c, mix(color('#1d1d1f'), paint, checks), start.mul(worn.mul(0.6).add(0.4)));

  // Meio-fio: tangerina e creme nas curvas, caiado e gasto nas retas
  const kerb = smoothstep(-0.01, 0.01, abs(lat).sub(half));
  const tooth = step(0.5, fract(s.div(2)));
  const corner = mix(color('#e9dfca'), color('#c9502a'), tooth);
  const lime = mix(color('#8e8a82'), color('#d5cec0'), worn);
  const kerbColor = mix(lime, corner, smoothstep(0.35, 0.6, bend)).mul(fine.mul(0.2).add(0.92));
  // O grão da foto passa por cima da borracha e da pintura, que assentam nas pedras
  c = c.mul(mix(float(1), skin.tone, cover.mul(0.8).oneMinus()));
  c = mix(c, kerbColor, kerb);
  c = mix(c, c.mul(0.4), smoothstep(0.03, 0.01, abs(abs(lat).sub(half))));

  const m = new T.MeshStandardNodeMaterial();
  pave(
    m,
    {
      color: c,
      rough: mix(float(0.88), float(0.68), smoothstep(0, 0.7, blotch))
        .sub(rubber.mul(0.25))
        .add(skin.rough),
      height: kerb.mul(0.03).sub(cover.mul(0.01)),
      skin: { ...skin, tilt: skin.tilt.mul(max(kerb, cover).mul(0.75).oneMinus()) },
      // A água corre para a sarjeta
      hollow: smoothstep(1.5, 0.1, min(side, half.sub(lat)))
        .mul(0.2)
        .sub(kerb.mul(0.9)),
    },
    stage,
  );
  const out = (p0: AxisPoint): number => p0.width / 2 + KERB + 0.05;
  return new T.Mesh(
    ribbon((q) => -out(q), out, 0, 6),
    m,
  );
}

/** O calçadão da orla fica do lado do mar (à direita de quem corre). */
export const isSeaside = (s: number): boolean => s < 235 || s > AXIS.length - 40;

function sidewalks(stage: Stage): T.Object3D {
  const st = attribute<'vec4'>('street', 'vec4');
  const p = positionWorld.xz;
  const near = smoothstep(0.3, 0.04, fwidth(p.x).add(fwidth(p.y)));
  const fine = mx_fractal_noise_float(p.mul(0.8), 3);
  // Escamas de pedra portuguesa no calçadão; placas de concreto na cidade
  const out = abs(st.y)
    .sub(st.z)
    .sub(KERB + BARRIER.thick);
  const q = vec2(st.x.div(1.6), out.div(0.8));
  const row = floor(q.y);
  const u = fract(q.x.add(mod(row, 2).mul(0.5))).sub(0.5);
  const v = fract(q.y);
  const scale = smoothstep(-0.05, 0.05, length(vec2(u.mul(2), v)).sub(0.92));
  const cobble = mx_noise_float(p.mul(17)).mul(near).mul(0.35).add(1);
  const wave = mix(color('#d9d2c4'), color('#3b3c40'), scale).mul(cobble);
  const slab = abs(fract(vec2(st.x.div(1.7), out.div(1.7))).sub(0.5)).mul(1.7);
  const joint = max(line(slab.x.sub(0.85), 0.012), line(slab.y.sub(0.85), 0.012));
  const plate = hash(
    floor(st.x.div(1.7))
      .add(floor(out.div(1.7)).mul(97))
      .add(900),
  );
  const concrete = mix(color('#8d877d'), color('#a59d90'), plate).mul(joint.mul(-0.5).add(1));
  const seaside = step(st.y, 0).mul(max(step(st.x, 235), step(AXIS.length - 40, st.x)));
  // Canto com a fachada: a luz do céu chega menos ali (VIS-03)
  const nook = smoothstep(0.9, 0, abs(out.sub(SIDEWALK)))
    .mul(seaside.oneMinus())
    .mul(0.35)
    .oneMinus();
  const c = mix(concrete, wave, seaside).mul(fine.mul(0.22).add(0.95)).mul(nook);
  const m = new T.MeshStandardNodeMaterial();
  pave(
    m,
    { color: c, rough: float(0.85), height: joint.mul(-0.01), plain: true, hollow: float(-0.1) },
    stage,
  );
  const g = new T.Group();
  const inner = (q0: AxisPoint): number => q0.width / 2 + KERB + BARRIER.thick * 0.4;
  g.add(
    new T.Mesh(
      ribbon(inner, (q0) => inner(q0) + SIDEWALK + 0.4, 0.06, 1),
      m,
    ),
    new T.Mesh(
      ribbon(
        (q0) => -inner(q0) - (isSeaside(q0.s) ? 6 : SIDEWALK + 0.4),
        (q0) => -inner(q0),
        0.06,
        1,
      ),
      m,
    ),
  );
  return g;
}

/** Terra firme até a linha da costa, com mureta e grama no cabo do farol. */
function land(stage: Stage): T.Object3D {
  const g = new T.Group();
  const curve = new T.CatmullRomCurve3(
    COAST.map(([x, z]) => new T.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.4,
  );
  const edge = curve.getPoints(110);
  const shape = new T.Shape([
    ...edge.map((e) => new T.Vector2(e.x, -e.z)),
    new T.Vector2(900, -620),
    new T.Vector2(900, 620),
  ]);
  const p = positionWorld.xz;
  const blotch = mx_fractal_noise_float(p.mul(0.09), 3);
  const fine = mx_fractal_noise_float(p.mul(0.7), 3);
  const cape = smoothstep(58, 40, length(p.sub(vec2(LIGHTHOUSE.x - 14, LIGHTHOUSE.z + 6))).add(fine.mul(9)));
  const dust = mix(color('#77706a'), color('#968b7c'), smoothstep(-0.4, 0.5, blotch));
  const grass = mix(color('#5d6b38'), color('#8b8a4c'), smoothstep(-0.4, 0.6, blotch.add(fine)));
  const c = mix(dust, grass, cape).mul(fine.mul(0.3).add(1));
  const m = new T.MeshStandardNodeMaterial();
  pave(
    m,
    { color: c, rough: float(0.92), height: fine.mul(0.03), plain: true, hollow: cape.mul(-0.5) },
    stage,
  );
  const ground = new T.Mesh(new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, -0.1, 0), m);
  g.add(ground);

  const wall = new Mesher({});
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1];
    const b = edge[i];
    if (Math.abs(a.z) > 420) continue;
    wall.quad(
      [
        [a.x - 0.5, -1.8, a.z],
        [b.x - 0.5, -1.8, b.z],
        [b.x, 0.35, b.z],
        [a.x, 0.35, a.z],
      ],
      {},
    );
    wall.quad(
      [
        [a.x, 0.35, a.z],
        [b.x, 0.35, b.z],
        [b.x + 0.6, 0.35, b.z],
        [a.x + 0.6, 0.35, a.z],
      ],
      {},
    );
    wall.quad(
      [
        [a.x + 0.6, 0.35, a.z],
        [b.x + 0.6, 0.35, b.z],
        [b.x + 0.6, -0.2, b.z],
        [a.x + 0.6, -0.2, a.z],
      ],
      {},
    );
  }
  const stone = new T.MeshStandardNodeMaterial({ roughness: 0.95, side: T.DoubleSide });
  streetLit(stone, mix(color('#8d8578'), color('#5d574e'), smoothstep(-0.3, 0.5, fine)), stage);
  g.add(new T.Mesh(wall.build(), stone));
  return g;
}

const JERSEY: [number, number][] = [
  [0.25, 0],
  [0.25, 0.1],
  [0.14, 0.32],
  [0.09, BARRIER.height],
];
const BEAM: [number, number][] = [
  [0.02, 0.42],
  [0.1, 0.48],
  [0.1, 0.54],
  [0.03, 0.6],
  [0.1, 0.66],
  [0.1, 0.72],
  [0.02, 0.78],
];

/** Muretas de concreto na cidade e guard-rail na orla. Seguem as mesmas caixas da física. */
function barriers(stage: Stage): T.Object3D {
  const sizes = { track: 4 };
  const concrete = new Mesher(sizes);
  const steel = new Mesher(sizes);
  for (const b of BARRIERS) {
    const to = frame(b.x, b.z, b.heading);
    const hd = b.d / 2;
    const bend = inCorner(b.s);
    const rail = b.style === 'guardrail';
    const mesh = rail ? steel : concrete;
    const profile = rail ? BEAM : JERSEY;
    // Face da pista: -X local quando a barreira está à esquerda
    const road = -b.side;
    for (const face of [1, -1]) {
      for (let k = 1; k < profile.length; k++) {
        const [x0, y0] = profile[k - 1];
        const [x1, y1] = profile[k];
        const shift = rail ? road * 0.12 : 0;
        const thin = rail && face !== road ? 0.35 : 1;
        const a0 = to(shift + x0 * face * thin, y0, -hd * face);
        const b0 = to(shift + x0 * face * thin, y0, hd * face);
        const b1 = to(shift + x1 * face * thin, y1, hd * face);
        const a1 = to(shift + x1 * face * thin, y1, -hd * face);
        const s0 = b.s - hd * face;
        const s1 = b.s + hd * face;
        mesh.quad([b0, a0, a1, b1], {
          track: [s1, y0, bend, face, s0, y0, bend, face, s0, y1, bend, face, s1, y1, bend, face],
        });
      }
    }
    const cap = { track: [b.s, BARRIER.height, bend, 0] };
    if (!rail) {
      const t = JERSEY[3][0];
      concrete.quad(
        [to(-t, 0.9, hd), to(t, 0.9, hd), to(t, 0.9, -hd), to(-t, 0.9, -hd)] as [Point, Point, Point, Point],
        cap,
      );
    } else {
      const n = Math.max(1, Math.round(b.d / 2.6));
      for (let i = 0; i < n; i++) {
        const z = -hd + ((i + 0.5) / n) * b.d;
        steel.box(to, [-0.06, 0.06], [0, 0.8], [z - 0.07, z + 0.07], cap);
      }
    }
  }
  const tr = attribute<'vec4'>('track', 'vec4');
  const dirt = mx_fractal_noise_float(vec2(tr.x.mul(0.6), tr.y.mul(2.4)), 3);
  const seam = smoothstep(0.012, 0.004, abs(fract(tr.x.div(4)).sub(0.5)));
  const cm = new T.MeshStandardNodeMaterial({ roughness: 0.9 });
  let c = mix(color('#bdb3a3'), color('#8a8073'), smoothstep(-0.2, 0.6, dirt));
  const band = step(0.42, tr.y)
    .mul(step(tr.y, 0.8))
    .mul(step(0.001, abs(tr.w)));
  const teal = band.mul(step(0.5, fract(tr.x.div(8)))).mul(smoothstep(-0.7, 0.1, dirt));
  // A tinta sai primeiro do que está saltado no concreto
  const skin = onWall(stage, 'concrete');
  const paint = smoothstep(1.35, 1, skin.tone.add(dirt.mul(0.35)));
  c = mix(c, color('#1f8f8f'), teal.mul(0.85).mul(paint).mul(step(tr.z, 0.5)));
  // Nas curvas a mureta avisa em tangerina e creme
  const warn = mix(color('#e9dfca'), color('#c9502a'), step(0.5, fract(tr.x.div(3).add(tr.y.mul(0.5)))));
  c = mix(
    c,
    warn,
    band
      .mul(step(0.5, tr.z))
      .mul(smoothstep(-0.9, 0, dirt))
      .mul(paint.mul(0.6).add(0.4)),
  );
  // Riscos de pneu e tinta de quem encostou
  const scuff = smoothstep(0.25, 0.6, mx_noise_float(vec2(tr.x.mul(0.35), tr.y.mul(9))));
  c = mix(c, color('#2a2826'), scuff.mul(smoothstep(0.75, 0.2, tr.y)).mul(0.55));
  // Água que escorre do topo e barro na base
  const runs = smoothstep(0.1, 0.6, mx_noise_float(vec2(tr.x.mul(4.5), tr.y.mul(0.5))));
  c = c.mul(
    runs
      .mul(smoothstep(0.15, 0.85, tr.y))
      .mul(0.35)
      .oneMinus(),
  );
  c = c.mul(
    smoothstep(0.3, 0, tr.y.add(dirt.mul(0.2)))
      .mul(0.4)
      .oneMinus(),
  );
  streetLit(cm, mix(c, c.mul(0.35), seam).mul(skin.tone), stage, undefined, lampRelief(skin.tilt));
  cm.roughnessNode = skin.rough.add(0.9);
  cm.normalNode = bent(normalView, skin.tilt);

  const sm = new T.MeshStandardNodeMaterial({ roughness: 0.42, metalness: 0.65, side: T.DoubleSide });
  const rust = smoothstep(0.2, 0.7, mx_fractal_noise_float(positionWorld.mul(1.3), 3));
  streetLit(sm, mix(color('#a9afb2'), color('#7b4a30'), rust.mul(0.7)), stage);
  const g = new T.Group();
  g.add(
    passes(new T.Mesh(concrete.build(), cm), { shadow: true, reflection: true }),
    passes(new T.Mesh(steel.build(), sm), { shadow: true, reflection: true }),
  );
  return g;
}

/** Placas de seta no lado de fora de cada curva: mostram para onde ela vai. */
function chevrons(stage: Stage): T.Object3D {
  const board = new Mesher({ arrow: 2 });
  for (const c of AXIS.corners) {
    const turn = c.side === 'esquerda' ? 1 : -1;
    for (const b of BARRIERS) {
      if (b.side === turn || b.s < c.from + 1 || b.s > c.to + 7) continue;
      const near = Math.round((b.s - c.from) / 6) * 6 + c.from;
      if (Math.abs(near - b.s) > 1.5) continue;
      const road = -b.side;
      // Vira a placa para quem chega: entre a contramão e o centro da curva
      const yaw = b.heading + Math.PI + road * -0.9;
      const at = frame(b.x, b.z, b.heading)(-road * 0.05, 0, 0);
      const to = frame(at[0], at[2], yaw);
      const flip = turn > 0 ? 1 : -1;
      board.quad([to(-0.62, 1.02, 0.03), to(0.62, 1.02, 0.03), to(0.62, 1.72, 0.03), to(-0.62, 1.72, 0.03)], {
        arrow: [-flip, -1, flip, -1, flip, 1, -flip, 1],
      });
      board.box(to, [-0.66, 0.66], [0.98, 1.76], [-0.03, 0.02], { arrow: [9, 9] });
      for (const x of [-0.45, 0.45])
        board.box(to, [x - 0.03, x + 0.03], [0.6, 1], [-0.03, 0.01], { arrow: [9, 9] });
    }
  }
  const a = attribute<'vec2'>('arrow', 'vec2');
  const on = step(a.x, 2);
  // Seta para a esquerda de quem lê quando a curva é à esquerda
  const d = fract(a.x.add(abs(a.y).mul(-0.55)).mul(1.15).add(0.1)) as Float;
  const shape = step(d, 0.5).mul(on);
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.5 });
  const c = mix(color('#14363a'), color('#f3ead6'), shape).mul(on.mul(0.7).add(0.3));
  streetLit(
    m,
    c,
    stage,
    // De dia, contra o sol, a seta também tem luz própria: sem ela, some perto do disco
    stage.night
      ? mix(color('#062a2c'), color('#19e3d2'), shape).mul(on).mul(0.7)
      : color('#f3ead6').mul(shape).mul(0.45),
  );
  return passes(new T.Mesh(board.build(), m), { shadow: true, reflection: true });
}

export function createStreet(stage: Stage): T.Group {
  const g = new T.Group();
  // `passes` também faz o piso receber sombra: sem ele, o carro flutua na rua (VIS-03)
  for (const floor of [land(stage), sidewalks(stage), road(stage)]) g.add(passes(floor, {}));
  g.add(barriers(stage), chevrons(stage));
  return g;
}
