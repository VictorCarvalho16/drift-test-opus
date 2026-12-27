import * as T from 'three/webgpu';
import { QUALITY, type Quality, type TrackDef, type Weather } from '../contracts';
import { ATMOSPHERE, createEnvironment, createFog, createSky, type Atmosphere } from './atmosphere';
import { createFarol, farolLamps } from './farol-scene';
import { createSea } from './ground';
import { createPatio, patioLamps, type Place } from './patio-scene';
import { createReflection } from './paving';
import { Cones } from './props';
import { carUniform, GlowMap, LAYER, passes, sceneTime, type Lamp, type Stage } from './stage';
import type { Surfaces } from './surface';

export interface WorldOptions {
  renderer: T.WebGPURenderer;
  camera: T.Camera;
  track: TrackDef;
  weather: Weather;
  quality: Quality;
  /** Quem cria a cena é o dono delas: `dispose` não as solta. */
  surfaces: Surfaces;
  /** Falso: sem sombra do sol, e o escuro debaixo do carro compensa. */
  shadow: boolean;
}

/** Uma área num clima: tudo o que é fixo na cena. Descartar com `dispose` antes de criar outra. */
export class World {
  readonly root = new T.Group();
  readonly atmosphere: Atmosphere;
  readonly fog: T.Node<'vec4'>;
  readonly cones: Cones;
  readonly environment: T.RenderTarget;
  /** Lâmpadas de verdade perto de um ponto: a textura de luz não serve para o carro. */
  readonly bulbs: readonly Lamp[];
  private readonly stage: Stage;
  private readonly place: Place;

  constructor(o: WorldOptions) {
    const night = o.weather === 'molhado';
    const circuit = o.track.route !== undefined;
    this.atmosphere = ATMOSPHERE[o.weather];
    this.fog = createFog(o.weather);
    this.stage = {
      quality: o.quality,
      surfaces: o.surfaces,
      weather: o.weather,
      night,
      shadow: o.shadow,
      density: QUALITY[o.quality].density,
      glow: !night
        ? null
        : circuit
          ? new GlowMap(farolLamps(), 25, 30, 200)
          : new GlowMap(patioLamps(), 0, 0, 150),
      reflection: night ? createReflection(o.quality, o.camera) : null,
      car: carUniform(),
    };
    this.environment = createEnvironment(o.renderer, o.weather);
    this.place = circuit ? createFarol(this.stage) : createPatio(o.track, this.stage);
    this.bulbs = night ? this.place.bulbs : [];
    this.cones = new Cones(o.track.cones.length, this.stage);
    const sky = passes(createSky(o.weather), { reflection: true });
    sky.receiveShadow = false;
    this.root.add(sky, passes(createSea(night), {}), this.place.root);
    if (this.stage.reflection) this.root.add(this.stage.reflection.target);
    this.root.updateMatrixWorld(true);
    this.root.traverse((c) => (c.matrixAutoUpdate = false));
    if (this.place.beam) this.place.beam.matrixAutoUpdate = true;
    this.root.add(this.cones.mesh);
  }

  /** Uma vez por quadro: detalhe por distância, relógio da cena (s) e sombra de contato do carro. */
  update(camera: T.Vector3, x: number, z: number, heading: number, seconds: number): void {
    sceneTime.value = seconds;
    for (const f of this.place.fields) f.update(camera.x, camera.z);
    if (this.place.beam) this.place.beam.rotation.y = seconds * 0.45;
    this.stage.car.value.set(x, z, Math.sin(heading), Math.cos(heading));
  }

  /** Liga ou apaga o reflexo do chão, para comparar. Só a página de desenvolvimento usa. */
  mirror(camera: T.Camera, on: boolean): void {
    const layers = this.stage.reflection?.reflector.getVirtualCamera(camera).layers;
    if (on) layers?.set(LAYER.reflection);
    else layers?.disableAll();
  }

  dispose(): void {
    this.root.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const m of [mesh.material].flat()) disposeMaterial(m);
      if ((mesh as T.InstancedMesh).isInstancedMesh) (mesh as T.InstancedMesh).dispose();
    });
    this.stage.glow?.texture.dispose();
    this.stage.reflection?.dispose();
    this.environment.dispose();
    this.root.clear();
  }
}

/** Solta o material e as texturas próprias guardadas nos nós dele. */
function disposeMaterial(m: T.Material): void {
  for (const value of Object.values(m)) {
    if (!(value as T.Node | null)?.isNode) continue;
    (value as T.Node).traverse((n) => {
      const t = (n as unknown as { value?: unknown }).value as T.Texture | undefined;
      if (t?.isTexture && (t as T.CanvasTexture).isCanvasTexture) t.dispose();
    });
  }
  m.dispose();
}
