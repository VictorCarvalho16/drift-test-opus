import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, type CarAsset, type CarDims, type CarSnapshot } from '../contracts';

export const CAR_ASSET: CarAsset = {
  url: `assets/${import.meta.env.VITE_CAR_FILE}`,
  wheelNodes: ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'],
  staticWheelParts: /Caliper/,
  wheelbase: 2.66,
  track: 1.6,
  wheelRadius: 0.36,
  paint: [{ match: /^Livery/, color: '#d9622b' }],
  credit:
    '"JDM style Drift Car", de SpatialNeglect (sketchfab.com/jeandiz), licença CC BY 4.0. Modificado: marcas removidas, geometria simplificada, cores alteradas. Sem endosso do autor.',
};

/** Baixa o modelo; em `.json`, ele vem como texto em base64. */
async function fetchModel(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`o modelo do carro não baixou (${r.status})`);
  if (!url.endsWith('.json')) return r.arrayBuffer();
  const [text] = (await r.json()) as [string];
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
}

interface Hub {
  steer: T.Group;
  spin: T.Group;
  x: number;
  z: number;
}

/** Carro visual. Interpola entre dois estados da física e nunca escreve neles. */
export class CarModel {
  readonly root = new T.Group();
  private readonly hubs: Hub[] = [];
  private readonly q2 = new T.Quaternion();
  private readonly euler = new T.Euler(0, 0, 0, 'YZX');

  private constructor(private readonly dims: CarDims) {}

  static async load(asset: CarAsset, dims: CarDims, frontWeight: number): Promise<CarModel> {
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(await fetchModel(asset.url), '');
    const model = new CarModel(dims);
    const car = gltf.scene;
    car.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      const mat = mesh.material as T.MeshStandardMaterial;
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
      model.root.add(steer);
      node.removeFromParent();
      model.hubs.push({ steer, spin, x: 0, z: 0 });
    });
    const sz = dims.wheelbase / asset.wheelbase;
    car.scale.set((dims.track / asset.track) * 1.02, wheelScale, sz);
    const zf = dims.wheelbase * (1 - frontWeight);
    car.position.set(0, -dims.cgHeight, zf - frontZ * sz);
    model.root.add(car);
    model.setBalance(frontWeight);
    return model;
  }

  private setBalance(frontWeight: number): void {
    const zf = this.dims.wheelbase * (1 - frontWeight);
    this.hubs.forEach((h, i) => {
      h.x = i % 2 === 0 ? this.dims.track / 2 : -this.dims.track / 2;
      h.z = i < 2 ? zf : zf - this.dims.wheelbase;
    });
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
    for (let i = 0; i < 4; i++) {
      const h = this.hubs[i];
      const w0 = a.wheels[i];
      const w1 = b.wheels[i];
      const travel = clamp(w0.travel + (w1.travel - w0.travel) * k, -0.09, 0.09);
      h.steer.position.set(h.x, this.dims.wheelRadius - this.dims.cgHeight + travel, h.z);
      const side = i % 2 === 0 ? 1 : -1;
      // Topo para a esquerda = giro negativo em Z
      this.euler.set(0, w0.steer + (w1.steer - w0.steer) * k, -w1.camber * side);
      h.steer.quaternion.setFromEuler(this.euler);
      h.spin.rotation.x = w0.spin + (w1.spin - w0.spin) * k;
    }
  }
}
