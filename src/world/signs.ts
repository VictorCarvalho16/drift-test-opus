import * as T from 'three/webgpu';
import { attribute, color, float, mix, texture, uv } from 'three/tsl';
import { frame, Mesher } from './kit';
import { passes, streetLit, type Lamp, type Stage } from './stage';

/** Marcas fictícias de docs/ART_DIRECTION.md. */
export const BRANDS = ['Ondalume', 'Zumbiri', 'Pixuri', 'Borrax'] as const;
const INK = ['#19e3d2', '#ff3d8b', '#ffb02e', '#8f7bff'];
const PAPER = ['#0d2b30', '#2b1222', '#33200d', '#191633'];

export interface Sign {
  x: number;
  y: number;
  z: number;
  /** Para onde a face olha (rad, 0 = +Z). */
  yaw: number;
  /** Largura do letreiro; a altura é metade. Em pé, o texto corre de baixo para cima. */
  size: number;
  brand: number;
  upright?: boolean;
  bothSides?: boolean;
}

/** Desenho de cada marca, em volta da origem, com 512 × 256 unidades. */
const EMBLEMS: ((c: CanvasRenderingContext2D) => void)[] = [
  (c) => {
    // Ondas sob o nome
    for (let k = 0; k < 2; k++) {
      c.beginPath();
      for (let x = -190; x <= 190; x += 4) c.lineTo(x, 62 + k * 20 + Math.sin(x / 24 + k) * 8);
      c.stroke();
    }
  },
  (c) => {
    // Moldura quebrada com raio
    c.strokeRect(-222, -98, 444, 196);
    c.beginPath();
    for (const [x, y] of [
      [-20, 98],
      [16, 56],
      [-8, 56],
      [30, 18],
    ])
      c.lineTo(x + 170, y - 118);
    c.stroke();
  },
  (c) => {
    // Sol nascente
    c.beginPath();
    c.arc(0, -46, 34, Math.PI, 0);
    c.stroke();
    for (let k = 0; k <= 6; k++) {
      const a = Math.PI + (k / 6) * Math.PI;
      c.beginPath();
      c.moveTo(Math.cos(a) * 46, -46 + Math.sin(a) * 46);
      c.lineTo(Math.cos(a) * 64, -46 + Math.sin(a) * 64);
      c.stroke();
    }
  },
  (c) => {
    // Hexágono atrás do nome
    c.beginPath();
    for (let k = 0; k < 6; k++)
      c.lineTo(Math.cos((k * Math.PI) / 3) * 236, Math.sin((k * Math.PI) / 3) * 112);
    c.closePath();
    c.stroke();
  },
];
const FONTS = [
  'italic 700 88px Georgia, serif',
  '900 92px "Arial Black", Arial, sans-serif',
  '800 104px "Trebuchet MS", Verdana, sans-serif',
  '700 100px "Courier New", monospace',
];
const NAME_Y = [0, 12, 42, 4];

/** Letreiros desenhados por código: quatro células num atlas 2 × 2, com tubo claro e halo. */
function atlas(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  BRANDS.forEach((name, i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 256;
    c.save();
    c.beginPath();
    c.rect(x, y, 512, 256);
    c.clip();
    c.fillStyle = PAPER[i];
    c.fillRect(x, y, 512, 256);
    c.translate(x + 256, y + 128);
    c.lineJoin = c.lineCap = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = FONTS[i];
    const fit = Math.min(1, 410 / c.measureText(name).width);
    const draw = (width: number, style: string, glow: number): void => {
      c.strokeStyle = style;
      c.lineWidth = width;
      c.shadowColor = INK[i];
      c.shadowBlur = glow;
      EMBLEMS[i](c);
      c.save();
      c.translate(0, NAME_Y[i]);
      c.scale(fit, fit);
      c.strokeText(name, 0, 0);
      c.restore();
    };
    draw(9, INK[i], 26);
    draw(7, INK[i], 0);
    draw(2.5, '#fff8ef', 0);
    c.restore();
  });
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Luz colorida que cada letreiro joga na calçada. Raio curto: não chega à linha de corrida. */
export const signLamps = (signs: Sign[]): Lamp[] =>
  signs.map((s) => ({
    x: s.x + Math.sin(s.yaw) * 1.6,
    z: s.z + Math.cos(s.yaw) * 1.6,
    radius: 3 + s.size * 0.35,
    color: INK[s.brand],
    power: 2.6,
  }));

export function createSigns(signs: Sign[], stage: Stage): T.Mesh {
  const m = new Mesher({ uv: 2, face: 1 });
  for (const s of signs) {
    const w = (s.upright ? s.size / 2 : s.size) / 2;
    const h = (s.upright ? s.size : s.size / 2) / 2;
    const u = (s.brand % 2) * 0.5;
    const v = s.brand < 2 ? 0.5 : 0;
    const map = s.upright
      ? [u, v + 0.5, u, v, u + 0.5, v, u + 0.5, v + 0.5]
      : [u, v, u + 0.5, v, u + 0.5, v + 0.5, u, v + 0.5];
    const to = frame(s.x, s.z, s.yaw);
    const y = s.y;
    m.box(to, [-w - 0.06, w + 0.06], [y - h - 0.06, y + h + 0.06], [-0.12, 0.08], { uv: [0, 0], face: [0] });
    m.quad([to(-w, y - h, 0.1), to(w, y - h, 0.1), to(w, y + h, 0.1), to(-w, y + h, 0.1)], {
      uv: map,
      face: [1],
    });
    if (s.bothSides)
      m.quad([to(w, y - h, -0.14), to(-w, y - h, -0.14), to(-w, y + h, -0.14), to(w, y + h, -0.14)], {
        uv: map,
        face: [1],
      });
  }
  const on = attribute<'float'>('face', 'float');
  const ink = texture(atlas(), uv()).rgb;
  const mat = new T.MeshStandardNodeMaterial({ roughness: 0.5 });
  const c = mix(color('#2b2d30'), ink, on);
  streetLit(
    mat,
    c,
    stage,
    ink
      .mul(ink)
      .mul(on)
      .mul(float(stage.night ? 3.4 : 0.25)),
  );
  return passes(new T.Mesh(m.build(), mat), { shadow: true, reflection: true });
}
