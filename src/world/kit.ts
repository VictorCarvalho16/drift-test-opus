import * as T from 'three/webgpu';

/** Aleatório com semente: o cenário é sempre o mesmo. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const UP = new T.Vector3(0, 1, 0);
const mat4 = new T.Matrix4();
/** Matriz de uma peça. Reaproveita o mesmo objeto: use ou copie antes da próxima chamada. */
export const place = (x: number, y: number, z: number, ry: number, sx = 1, sy = sx, sz = sx): T.Matrix4 =>
  mat4.compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromAxisAngle(UP, ry),
    new T.Vector3(sx, sy, sz),
  );

export const box = (w: number, h: number, d: number, x: number, y: number, z: number): T.BufferGeometry =>
  new T.BoxGeometry(w, h, d).translate(x, y, z);

export function instanced(
  geo: T.BufferGeometry,
  mat: T.Material,
  n: number,
  set: (i: number) => T.Matrix4,
  tint?: (i: number) => string,
): T.InstancedMesh {
  const m = new T.InstancedMesh(geo, mat, n);
  const c = new T.Color();
  for (let i = 0; i < n; i++) {
    m.setMatrixAt(i, set(i));
    if (tint) m.setColorAt(i, c.set(tint(i)));
  }
  return m;
}

export type Point = readonly [number, number, number];
/** Junta quadriláteros e caixas em uma só malha, com os atributos que o material precisar. */
export class Mesher {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly extra: Record<string, number[]>;
  constructor(private readonly sizes: Record<string, number>) {
    this.extra = Object.fromEntries(Object.keys(sizes).map((k) => [k, []]));
  }
  get empty(): boolean {
    return this.pos.length === 0;
  }

  /** Cantos em sentido anti-horário vistos de fora. Um atributo vale para os quatro ou é dado por canto. */
  quad(p: readonly [Point, Point, Point, Point], attrs: Record<string, readonly number[]>): void {
    const [a, b, , d] = p;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...p[i]);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      for (const k in this.sizes) {
        const size = this.sizes[k];
        const from = attrs[k];
        const o = from.length === size ? 0 : i * size;
        for (let j = 0; j < size; j++) this.extra[k].push(from[o + j]);
      }
    }
  }

  /** Caixa sem fundo, em coordenadas locais levadas ao mundo por `to`. */
  box(
    to: (x: number, y: number, z: number) => Point,
    x: [number, number],
    y: [number, number],
    z: [number, number],
    attrs: Record<string, readonly number[]>,
  ): void {
    const [x0, x1] = x;
    const [y0, y1] = y;
    const [z0, z1] = z;
    const q = (...c: [number, number, number][]): void =>
      this.quad(c.map((k) => to(...k)) as unknown as [Point, Point, Point, Point], attrs);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
  }

  build(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    for (const k in this.sizes) g.setAttribute(k, new T.Float32BufferAttribute(this.extra[k], this.sizes[k]));
    return g;
  }
}

/** Leva coordenadas locais (x para o lado, z para a frente) ao mundo, com a rotação de `BoxDef`. */
export const frame = (
  cx: number,
  cz: number,
  heading: number,
): ((x: number, y: number, z: number) => Point) => {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return (x, y, z) => [cx + x * c + z * s, y, cz - x * s + z * c];
};

/**
 * Peças repetidas com dois níveis de detalhe. A lista de cada nível é refeita quando a câmera anda alguns metros.
 */
export class LodField {
  readonly root = new T.Group();
  private readonly near: T.InstancedMesh[];
  private readonly far: T.InstancedMesh[];
  private readonly at = new T.Vector2(Infinity, Infinity);
  private readonly m = new T.Matrix4();

  constructor(
    private readonly matrices: Float32Array,
    near: [T.BufferGeometry, T.Material][],
    far: [T.BufferGeometry, T.Material][],
    private readonly range: number,
  ) {
    const n = Math.max(1, matrices.length / 16);
    const make = ([g, m]: [T.BufferGeometry, T.Material]): T.InstancedMesh => {
      const mesh = new T.InstancedMesh(g, m, n);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    };
    this.near = near.map(make);
    this.far = far.map(make);
    this.update(0, 0);
  }

  update(x: number, z: number): void {
    if (Math.hypot(x - this.at.x, z - this.at.y) < 6) return;
    this.at.set(x, z);
    let a = 0;
    let b = 0;
    for (let i = 0; i < this.matrices.length; i += 16) {
      this.m.fromArray(this.matrices, i);
      const e = this.m.elements;
      if (Math.hypot(e[12] - x, e[14] - z) < this.range) {
        for (const mesh of this.near) mesh.setMatrixAt(a, this.m);
        a++;
      } else {
        for (const mesh of this.far) mesh.setMatrixAt(b, this.m);
        b++;
      }
    }
    const close = (list: T.InstancedMesh[], n: number): void => {
      for (const mesh of list) {
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    close(this.near, a);
    close(this.far, b);
  }
}
