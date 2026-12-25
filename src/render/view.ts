import * as T from 'three/webgpu';
import {
  color,
  fog,
  mix,
  normalize,
  pass,
  positionWorld,
  cameraPosition,
  pow,
  rangeFogFactor,
  saturate,
  saturation,
  dot,
  vec3,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import {
  QUALITY,
  type Backend,
  type CarDims,
  type CarSnapshot,
  type Quality,
  type TrackDef,
} from '../contracts';
import {
  Cones,
  createEnvironment,
  createGround,
  createScenery,
  createSea,
  createSky,
  HORIZON,
  SUN,
} from '../world';
import { CAR_ASSET, CarModel } from './car-model';
import { ChaseCamera } from './chase-camera';
import { SkidMarks, Smoke } from './effects';

export interface ViewOptions {
  canvas: HTMLCanvasElement;
  quality: Quality;
  backend: Backend;
  track: TrackDef;
  dims: CarDims;
  frontWeight: number;
  /** Tamanho fixo em pixels, usado só em testes. */
  size?: [number, number];
}

/** Dono da cena, do renderizador e da câmera. Só lê estados da simulação. */
export class GameView {
  readonly camera: ChaseCamera;
  readonly backend: Backend;
  readonly problems: string[] = [];
  private readonly scene = new T.Scene();
  private readonly pipeline: T.RenderPipeline;
  private readonly sunLight: T.DirectionalLight;
  private readonly smoke: Smoke;
  private readonly marks = new SkidMarks();
  private readonly cones: Cones;
  private readonly timer: T.GPUTimer;

  private constructor(
    private readonly renderer: T.WebGPURenderer,
    private readonly o: ViewOptions,
    private readonly car: CarModel,
  ) {
    const q = QUALITY[o.quality];
    this.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl';
    const cam = new T.PerspectiveCamera(58, 1, 0.1, 2200);
    this.camera = new ChaseCamera(cam);
    const { scene } = this;
    scene.environment = createEnvironment(renderer);
    scene.environmentIntensity = 0.62;
    const toSun = saturate(dot(normalize(positionWorld.sub(cameraPosition)), vec3(SUN.x, SUN.y, SUN.z)));
    scene.fogNode = fog(mix(color('#c39a8b'), color(HORIZON), pow(toSun, 2)), rangeFogFactor(140, 1500));

    this.sunLight = new T.DirectionalLight('#ffc080', 5.6);
    this.sunLight.castShadow = true;
    const sh = this.sunLight.shadow;
    sh.mapSize.setScalar(q.shadowMap);
    Object.assign(sh.camera, { left: -42, right: 42, top: 30, bottom: -30, near: 1, far: 260 });
    sh.bias = -0.0004;
    sh.normalBias = 0.03;
    scene.add(this.sunLight, this.sunLight.target, new T.HemisphereLight('#8aa0c8', '#6b5a4a', 0.4));

    this.smoke = new Smoke(q.smoke);
    this.cones = new Cones(o.track.cones.length);
    scene.add(createSky(), createGround(), createSea(), createScenery(o.track, q.density));
    scene.add(car.root, this.cones.mesh, this.marks.mesh, this.smoke.mesh);

    this.pipeline = new T.RenderPipeline(renderer);
    const view = pass(scene, cam);
    const image = view.getTextureNode('output');
    const graded = saturation(q.bloom ? image.add(bloom(image, 0.22, 0.6, 1.0)) : image, 1.18);
    this.pipeline.outputNode = graded;
    this.timer = new T.GPUTimer(renderer);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  static async create(o: ViewOptions): Promise<GameView> {
    const q = QUALITY[o.quality];
    const renderer = new T.WebGPURenderer({
      canvas: o.canvas,
      antialias: q.msaa,
      forceWebGL: o.backend === 'webgl',
      powerPreference: 'high-performance',
    });
    await renderer.init();
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.AgXToneMapping;
    renderer.toneMappingExposure = 1.3;
    const car = await CarModel.load(
      { ...CAR_ASSET, url: import.meta.env.BASE_URL + CAR_ASSET.url },
      o.dims,
      o.frontWeight,
    );
    const view = new GameView(renderer, o, car);
    renderer.onDeviceLost = (info: { message?: string }): void => {
      view.problems.push(`Placa de vídeo parou de responder: ${info.message ?? 'sem detalhes'}`);
    };
    return view;
  }

  private resize(): void {
    const [w, h] = this.o.size ?? [window.innerWidth, window.innerHeight];
    // Tela de celular tem poucos pontos lógicos: dá para desenhar mais nítido com menos pixels que 1080p
    const small = w * h < 500_000 && this.o.quality !== 'baixo' ? 1.75 : 1;
    const most = Math.max(small, QUALITY[this.o.quality].maxPixelRatio);
    this.renderer.setPixelRatio(this.o.size ? 1 : Math.min(window.devicePixelRatio, most));
    this.renderer.setSize(w, h, !this.o.size);
    this.camera.camera.aspect = w / h;
    this.camera.camera.updateProjectionMatrix();
  }

  /** Compila os materiais antes de liberar o controle, para não engasgar na primeira curva. */
  async warmUp(s: CarSnapshot, props: Float32Array): Promise<void> {
    this.draw(s, s, 1, props, 0, false, 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera);
  }

  /** O carro mudou de lugar de repente. */
  teleported(heading: number): void {
    this.marks.lift();
    this.smoke.clear();
    this.camera.snap(heading);
  }

  /** Marcas de pneu usam todo passo da física que chega aqui, para não falhar em FPS baixo. */
  mark(s: CarSnapshot): void {
    this.marks.update(s);
  }

  draw(
    a: CarSnapshot,
    b: CarSnapshot,
    k: number,
    props: Float32Array,
    look: number,
    back: boolean,
    dt: number,
  ): void {
    this.car.update(a, b, k);
    this.cones.update(props);
    this.smoke.update(b, dt);
    this.camera.update(this.car.root, b, look, back, dt);
    const p = this.car.root.position;
    // Anda em passos inteiros para a sombra não tremer
    const gx = Math.round(p.x / 2) * 2;
    const gz = Math.round(p.z / 2) * 2;
    this.sunLight.target.position.set(gx, 0, gz);
    this.sunLight.position.copy(SUN).multiplyScalar(120).add(this.sunLight.target.position);
    this.pipeline.render();
  }

  /** Como `draw`, medindo o tempo de GPU em milissegundos (nulo se o navegador não informar). */
  measureGpu(draw: () => void, done: (ms: number | null) => void): void {
    this.timer.begin();
    draw();
    this.timer
      .end()
      .then((r) => done(r && r.delta > 0 ? r.delta : null))
      .catch(() => done(null));
  }

  get stats(): { width: number; height: number; drawCalls: number; triangles: number } {
    const { width, height } = this.renderer.domElement;
    const r = this.renderer.info.render;
    return { width, height, drawCalls: r.drawCalls, triangles: r.triangles };
  }
}
