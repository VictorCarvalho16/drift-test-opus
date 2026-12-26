import * as T from 'three/webgpu';
import { lights } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, degToRad, type CarAsset, type CarDims, type CarSnapshot } from '../contracts';
import { fetchAsset } from '../files';
import { createHalos, LAYER, passes, type Lamp } from '../world';

export const CAR_ASSET: CarAsset = {
  url: 'car.glb',
  wheelNodes: ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'],
  staticWheelParts: /Caliper/,
  wheelbase: 2.66,
  track: 1.6,
  wheelRadius: 0.36,
  paint: [{ match: /^Livery/, color: '#d9622b' }],
  credit:
    '"JDM style Drift Car", de SpatialNeglect (sketchfab.com/jeandiz), licença CC BY 4.0. Modificado: marcas removidas, geometria simplificada, cores alteradas. Sem endosso do autor.',
};

/** Peças que aparecem no reflexo do chão, e as que formam a silhueta usada na sombra e no fantasma. */
const MIRRORED = /Livery|front_spoiler|Tail_Lights|headlights|bottom|Glass/;
const OUTLINE = /Livery|front_spoiler|Spoiler|Glass|bottom/;
const BULBS = 2;
const RED = new T.Color('#ff1c0c');
const WHITE = new T.Color('#fff1dc');
const HEADLIGHT = 34;
/** Brilho das lanternas: posição e freio. */
const TAIL = 1.1;
const BRAKE = 4;
/** Quanto a inclinação da carroceria é ampliada na tela, e o máximo a mais (rad). */
const LEAN = 1.5;
const LEAN_MAX = degToRad(2.5);

interface Hub {
  steer: T.Group;
  spin: T.Group;
  x: number;
  z: number;
}

/** Carro visual. Interpola entre dois estados da física e nunca escreve neles. */
export class CarModel {
  /** Centro de gravidade da física. */
  readonly root = new T.Group();
  /** Tudo o que se vê. Desliza quando a distribuição de peso muda o centro de gravidade de lugar. */
  private readonly frame = new T.Group();
  /** Carroceria e faróis, sem as rodas: é o que se inclina a mais. */
  private readonly body = new T.Group();
  /** Ampliar a inclinação na tela. A física não muda. */
  lean = true;
  private readonly hubs: Hub[] = [];
  private readonly q2 = new T.Quaternion();
  private readonly euler = new T.Euler(0, 0, 0, 'YZX');
  private readonly materials = new Set<T.MeshStandardMaterial>();
  private readonly lamps: {
    mat: T.MeshStandardMaterial;
    tail: boolean;
    glow: T.Texture | null;
    tone: T.Color;
    day: number;
  }[] = [];
  private readonly night = new T.Group();
  /** Luzes dos postes próximos. Ficam fora da cena para iluminar só o carro. */
  private readonly bulbs = Array.from({ length: BULBS }, () => new T.PointLight('#ffb46b', 0, 0, 1.6));
  private street: readonly Lamp[] = [];
  private readonly lampBox = { head: new T.Box3(), tail: new T.Box3() };
  /** Silhueta em uma malha só: carroceria simples e quatro cilindros no lugar das rodas. */
  outline!: T.BufferGeometry;

  private cg: number;

  private constructor(
    private readonly dims: CarDims,
    private readonly frontWeight: number,
  ) {
    this.cg = dims.cgHeight;
    this.root.add(this.frame);
    for (const x of [0.62, -0.62]) {
      const spot = new T.SpotLight('#ffe9c9', 0, 70, degToRad(17), 0.95, 0.5);
      spot.position.set(x, 0.12, 1.95);
      spot.target.position.set(x * 3, -2.6, 24);
      spot.layers.enable(LAYER.reflection);
      this.night.add(spot, spot.target);
    }
    this.frame.add(this.body);
    this.body.add(this.night);
    this.night.visible = false;
  }

  static async load(asset: CarAsset, dims: CarDims, frontWeight: number): Promise<CarModel> {
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(await fetchAsset(asset.url), '');
    const model = new CarModel(dims, frontWeight);
    const car = gltf.scene;
    car.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as T.MeshStandardMaterial;
      passes(mesh, { reflection: MIRRORED.test(mat.name) });
      model.materials.add(mat);
      if (/headlights|Tail_Lights/.test(mat.name) && !model.lamps.some((l) => l.mat === mat))
        model.lamps.push({
          mat,
          tail: mat.name === 'Tail_Lights',
          glow: mat.emissiveMap,
          tone: mat.emissive.clone(),
          day: mat.emissiveIntensity,
        });
      for (const p of asset.paint) if (p.match.test(mat.name)) mat.color.set(p.color);
    });
    car.updateMatrixWorld(true);
    const wheelScale = dims.wheelRadius / asset.wheelRadius;
    const at = new T.Vector3();
    const nodes = asset.wheelNodes.map((n) => {
      const node = car.getObjectByName(n);
      if (!node) throw new Error(`O modelo do carro não tem a roda "${n}".`);
      return node;
    });
    let frontZ = 0;
    nodes.forEach((node, i) => {
      node.getWorldPosition(at);
      if (i === 0) frontZ = at.z;
      const steer = new T.Group();
      const spin = new T.Group();
      const holder = new T.Group();
      holder.position.copy(at);
      holder.updateMatrixWorld(true);
      steer.add(spin);
      // `attach` preserva a pose no mundo; depois o conjunto vai para o cubo da física
      const fixed = new T.Group();
      holder.add(steer);
      steer.add(fixed);
      holder.updateMatrixWorld(true);
      for (const part of [...node.children])
        (asset.staticWheelParts.test(part.name) ? fixed : spin).attach(part);
      holder.remove(steer);
      steer.scale.setScalar(wheelScale);
      model.frame.add(steer);
      node.removeFromParent();
      model.hubs.push({ steer, spin, x: 0, z: 0 });
    });
    const sz = dims.wheelbase / asset.wheelbase;
    car.scale.set((dims.track / asset.track) * 1.02, wheelScale, sz);
    const zf = dims.wheelbase * (1 - frontWeight);
    car.position.set(0, -dims.cgHeight, zf - frontZ * sz);
    model.body.add(car);
    model.placeHubs();
    model.addProxies(car);
    return model;
  }

  /** Versões baratas do carro para as passagens extras: a sombra custa um desenho em vez de quarenta. */
  private addProxies(car: T.Object3D): void {
    this.root.updateMatrixWorld(true);
    const pos: number[] = [];
    const v = new T.Vector3();
    const take = (g: T.BufferGeometry, m: T.Matrix4): void => {
      const p = g.getAttribute('position');
      const n = g.index?.count ?? p.count;
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(p, g.index?.getX(i) ?? i).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
      }
    };
    car.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const { name } = mesh.material as T.Material;
      if (name === 'Tail_Lights') this.lampBox.tail.setFromObject(mesh);
      if (name === 'headlights') this.lampBox.head.setFromObject(mesh);
      if (OUTLINE.test((mesh.material as T.Material).name)) take(mesh.geometry, mesh.matrixWorld);
    });
    const wheel = new T.CylinderGeometry(this.dims.wheelRadius, this.dims.wheelRadius, 0.25, 20).rotateZ(
      Math.PI / 2,
    );
    const m = new T.Matrix4();
    const body = pos.length / 3;
    for (const h of this.hubs)
      take(wheel, m.makeTranslation(h.x, this.dims.wheelRadius - this.dims.cgHeight, h.z));
    this.outline = new T.BufferGeometry();
    this.outline.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    this.outline.computeVertexNormals();
    // A sombra usa só a carroceria do contorno: as rodas dela esterçam e sobem com a suspensão (VIS-03)
    const shell = new T.BufferGeometry();
    shell.setAttribute('position', this.outline.getAttribute('position'));
    shell.setDrawRange(0, body);
    const shade = new T.Mesh(shell, new T.MeshBasicMaterial());
    shade.castShadow = true;
    shade.layers.set(LAYER.shadow);
    this.frame.add(shade);
    const rubber = new T.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.8 });
    for (const h of this.hubs) {
      const proxy = new T.Mesh(wheel, rubber);
      // O conjunto da roda já traz a escala do modelo; o cilindro nasce em metros
      proxy.scale.setScalar(1 / h.steer.scale.x);
      proxy.layers.set(LAYER.reflection);
      proxy.layers.enable(LAYER.shadow);
      proxy.castShadow = true;
      h.steer.add(proxy);
    }
  }

  /** Acende ou apaga o carro e escolhe que luzes o iluminam. Recompila os materiais dele. */
  setScene(sceneLights: T.Light[], street: readonly Lamp[]): void {
    const night = street.length > 0;
    this.street = street;
    this.night.visible = night;
    if (night && this.night.children.length === 4) {
      this.night.add(createHalos(this.bulbsAt(true), '#ff2414', 0.75, 0.5));
      this.night.add(createHalos(this.bulbsAt(false), '#ffe6c0', 0.9, 0.7));
      passes(this.night, { reflection: true });
    }
    const spots = this.night.children.filter((c) => (c as T.SpotLight).isSpotLight) as T.SpotLight[];
    for (const s of spots) s.intensity = night ? HEADLIGHT : 0;
    const node = night ? lights([...sceneLights, ...this.bulbs]) : null;
    for (const mat of this.materials) {
      (mat as T.Material & { lightsNode?: unknown }).lightsNode = node;
      mat.needsUpdate = true;
    }
    for (const l of this.lamps) {
      // Acesa, a peça inteira brilha com a própria cor; apagada, vale o desenho original
      l.mat.emissiveMap = night ? l.mat.map : l.glow;
      l.mat.emissive.copy(night ? (l.tail ? RED : WHITE) : l.tone);
      l.mat.emissiveIntensity = night ? (l.tail ? TAIL : 9) : l.day;
    }
  }

  /** Onde ficam lanternas ou faróis: as pontas da peça do modelo, um pouco para fora dela. */
  private bulbsAt(tail: boolean): [number, number, number][] {
    const b = this.lampBox[tail ? 'tail' : 'head'];
    const x = b.max.x * (tail ? 0.72 : 0.84);
    const z = tail ? b.min.z - 0.1 : b.max.z - 0.12;
    const y = tail ? b.max.y - 0.07 : (b.min.y + b.max.y) / 2;
    return [
      [x, y, z],
      [-x, y, z],
    ];
  }

  /** Os dois postes mais próximos, apagando com a distância para a troca não aparecer. */
  private lightFromStreet(): void {
    const p = this.root.position;
    let from = 0;
    for (const light of this.bulbs) {
      let best = Infinity;
      let pick: Lamp | undefined;
      for (const l of this.street) {
        const d = Math.hypot(l.x - p.x, l.z - p.z);
        if (d > from && d < best) {
          best = d;
          pick = l;
        }
      }
      from = best;
      const reach = pick ? pick.radius * 2.6 : 1;
      light.intensity = pick ? 70 * Math.max(0, 1 - best / reach) * (pick.radius / 9.5) : 0;
      if (pick) light.position.set(pick.x, 7.6, pick.z);
      light.updateMatrixWorld();
    }
  }

  private placeHubs(): void {
    const zf = this.dims.wheelbase * (1 - this.frontWeight);
    this.hubs.forEach((h, i) => {
      h.x = i % 2 === 0 ? this.dims.track / 2 : -this.dims.track / 2;
      h.z = i < 2 ? zf : zf - this.dims.wheelbase;
    });
  }

  /** Quanto a carroceria anda para a frente do centro de gravidade com esta distribuição de peso (m). */
  shiftFor(frontWeight: number): number {
    return this.dims.wheelbase * (this.frontWeight - frontWeight);
  }
  /** Acompanha o ajuste da física: peso na frente e altura do centro de gravidade. */
  fit(frontWeight: number, cgHeight: number): void {
    this.frame.position.z = this.shiftFor(frontWeight);
    this.cg = cgHeight;
  }

  update(a: CarSnapshot, b: CarSnapshot, k: number): void {
    this.root.position.set(
      a.position.x + (b.position.x - a.position.x) * k,
      a.position.y + (b.position.y - a.position.y) * k,
      a.position.z + (b.position.z - a.position.z) * k,
    );
    this.root.quaternion.set(a.rotation.x, a.rotation.y, a.rotation.z, a.rotation.w);
    this.q2.set(b.rotation.x, b.rotation.y, b.rotation.z, b.rotation.w);
    this.root.quaternion.slerp(this.q2, k);
    if (this.street.length) {
      this.lightFromStreet();
      for (const l of this.lamps) if (l.tail) l.mat.emissiveIntensity = b.input.brake > 0.05 ? BRAKE : TAIL;
    }
    // Chão plano: a inclinação do carro já é a da carroceria sobre as molas
    this.euler.setFromQuaternion(this.root.quaternion);
    const extra = this.lean ? LEAN : 0;
    this.body.rotation.set(
      clamp(this.euler.x * extra, -LEAN_MAX, LEAN_MAX),
      0,
      clamp(this.euler.z * extra, -LEAN_MAX, LEAN_MAX),
    );
    for (let i = 0; i < 4; i++) {
      const h = this.hubs[i];
      const w0 = a.wheels[i];
      const w1 = b.wheels[i];
      const travel = clamp(w0.travel + (w1.travel - w0.travel) * k, -0.09, 0.09);
      h.steer.position.set(h.x, this.dims.wheelRadius - this.cg + travel, h.z);
      const side = i % 2 === 0 ? 1 : -1;
      // Topo para a esquerda = giro negativo em Z
      this.euler.set(0, w0.steer + (w1.steer - w0.steer) * k, -w1.camber * side);
      h.steer.quaternion.setFromEuler(this.euler);
      h.spin.rotation.x = w0.spin + (w1.spin - w0.spin) * k;
    }
  }

  /** Solta o que a placa de vídeo guardou do carro para a cena anterior. Ele é refeito na próxima. */
  release(): void {
    this.root.traverse((o) => {
      const mesh = o as T.Mesh;
      if (mesh.isMesh) (mesh.material as T.Material).dispose();
    });
  }
  dispose(): void {
    this.root.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const mat = mesh.material as T.MeshStandardMaterial;
      for (const v of Object.values(mat)) if ((v as T.Texture | null)?.isTexture) (v as T.Texture).dispose();
      mat.dispose();
    });
    this.bulbs.forEach((b) => b.dispose());
  }
}
