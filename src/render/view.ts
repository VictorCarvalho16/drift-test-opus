import * as T from 'three/webgpu';
import { pass, saturation, uniform } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import {
  pixelRatio,
  QUALITY,
  shadowLevel,
  smokeLevel,
  type Backend,
  type Detail,
  type DetailChoice,
  type CarDims,
  type CarSnapshot,
  type FlyControls,
  type Quality,
  type Sharpness,
  type TrackDef,
  type Weather,
} from '../contracts';
import { LAYER, World, type Atmosphere, type Surfaces } from '../world';
import { CAR_ASSET, CarModel } from './car-model';
import { ChaseCamera } from './chase-camera';
import { createLanes, createMarks, SkidMarks, Smoke, Sparks, type Lane } from './effects';
import { FreeCamera } from './free-camera';
import { Garage, type GarageLook } from './garage';
import { Ghost } from './ghost';
import { MotionBlur } from './motion-blur';
import { shadowCenter, softShadow } from './shadow';
import { loadSurfaces } from './surfaces';

/** Meio tamanho da área coberta pela sombra do sol (m), vista da luz. */
const SHADOW = { x: 42, y: 30 };
/** Lado maior de uma foto (px): a imagem salva é mais nítida que a tela. No celular a memória é menor. */
const PHOTO = { desktop: 2560, touch: 2048 };
/** Lado do mapa de sombra em texels. */
const SHADOW_MAP: Record<Detail, number> = { alta: 4096, media: 2048, baixa: 1024, desligada: 1 };

export interface ViewOptions {
  canvas: HTMLCanvasElement;
  quality: Quality;
  backend: Backend;
  track: TrackDef;
  /** Padrão: seco. */
  weather?: Weather;
  /** Fumaça e sombra; sem dizer, seguem a qualidade. */
  smoke?: DetailChoice;
  shadow?: DetailChoice;
  /** Resolução do desenho em relação à tela. */
  sharpness?: Sharpness;
  touch?: boolean;
  dims: CarDims;
  frontWeight: number;
  /** Guarda a cena anterior para a volta ser rápida. Custa memória de vídeo: não usar no celular. */
  keepLast?: boolean;
  /** Tamanho fixo em pixels, usado só em testes. */
  size?: [number, number];
}

/** Efeitos que a página de desenvolvimento liga e desliga para comparar. O jogo não usa. */
export interface EffectSwitches {
  bloom: boolean;
  halos: boolean;
  shadow: boolean;
  reflection: boolean;
  particles: boolean;
}

/** Tudo o que depende da área e do clima. O carro e o fantasma passam de uma cena para a outra. */
class Scene {
  readonly world: World;
  smoke: Smoke;
  readonly sparks: Sparks;
  readonly marks: SkidMarks;
  private readonly scene = new T.Scene();
  private readonly pipeline: T.RenderPipeline;
  private readonly image: T.PassNode;
  private readonly glow: ReturnType<typeof bloom> | null;
  private readonly sun: T.DirectionalLight;
  private readonly ambient: T.HemisphereLight;
  private readonly vivid = uniform(1);
  private readonly blur: MotionBlur;
  /** Saída normal e, depois do primeiro uso, a com desfoque. */
  private readonly plain: T.Node;
  private blurred: T.Node | null = null;
  private lanes: T.Mesh | null = null;
  private numbers: T.Group | null = null;
  private readonly night: boolean;

  constructor(
    private readonly renderer: T.WebGPURenderer,
    quality: Quality,
    readonly track: TrackDef,
    readonly weather: Weather,
    private readonly camera: T.PerspectiveCamera,
    private readonly car: CarModel,
    surfaces: Surfaces,
    private readonly ghost: Ghost,
    cgHeight: number,
    smoke: Detail,
    shadow: Detail,
  ) {
    const q = QUALITY[quality];
    const wet = weather === 'molhado';
    this.night = wet;
    this.world = new World({
      renderer,
      camera,
      track,
      weather,
      quality,
      surfaces,
      shadow: shadow !== 'desligada',
    });
    const { atmosphere } = this.world;
    const { scene } = this;
    scene.environment = this.world.environment.texture;
    scene.environmentIntensity = atmosphere.environment;
    scene.fogNode = this.world.fog;
    renderer.toneMappingExposure = atmosphere.exposure;

    this.sun = new T.DirectionalLight(atmosphere.lightColor, atmosphere.lightPower);
    this.sun.castShadow = shadow !== 'desligada';
    const sh = this.sun.shadow;
    sh.mapSize.setScalar(SHADOW_MAP[shadow]);
    Object.assign(sh.camera, {
      left: -SHADOW.x,
      right: SHADOW.x,
      top: SHADOW.y,
      bottom: -SHADOW.y,
      near: 1,
      far: 260,
    });
    sh.bias = -0.0004;
    sh.normalBias = 0.03;
    sh.camera.layers.set(LAYER.shadow);
    if (shadow === 'alta') sh.filterNode = softShadow(259, SHADOW_MAP.alta);
    // Uma sombra por quadro, dividida entre a imagem e o reflexo
    sh.autoUpdate = false;
    const ambient = (this.ambient = new T.HemisphereLight(
      atmosphere.sky,
      atmosphere.ground,
      atmosphere.skyPower,
    ));
    for (const l of [this.sun, ambient]) l.layers.enable(LAYER.reflection);
    scene.add(this.sun, this.sun.target, ambient);

    this.smoke = new Smoke(smoke, wet);
    this.sparks = new Sparks(track.solids);
    this.marks = new SkidMarks(wet);
    scene.add(this.world.root, this.marks.mesh, this.smoke.mesh, this.sparks.mesh);
    this.enter();

    this.image = pass(scene, camera);
    this.glow = q.bloom ? bloom(this.image.getTextureNode('output'), atmosphere.bloom, 0.6, 1) : null;
    this.blur = new MotionBlur(cgHeight);
    this.pipeline = new T.RenderPipeline(renderer);
    this.pipeline.outputNode = this.plain = this.finish(this.image.getTextureNode('output'));
    // Com bloom, a lâmpada já brilha: o halo por cima somaria. No reflexo, que não tem bloom, ele fica
    if (this.glow) scene.traverse((o) => o.name === 'halo' && o.layers.disable(LAYER.main));
  }

  /** Põe o carro, o fantasma e a luz nesta cena: ao criar e ao voltar para ela. */
  enter(): void {
    this.scene.add(this.car.root, this.ghost.root);
    this.car.setScene([this.sun, this.ambient], this.world.bulbs);
    this.light(this.world.atmosphere);
  }

  /** Troca o nível da fumaça sem refazer a cena. */
  puff(level: Detail): void {
    if (this.smoke.level === level) return;
    this.smoke.mesh.removeFromParent();
    this.smoke.dispose();
    this.smoke = new Smoke(level, this.night);
    this.scene.add(this.smoke.mesh);
  }

  /** Tira o que é emprestado e o que a direção deixou, e mantém o resto pronto para a volta. */
  leave(): void {
    this.paint([]);
    this.marks.clear();
    this.smoke.clear();
    this.sparks.clear();
    this.car.root.removeFromParent();
    this.ghost.root.removeFromParent();
  }

  paint(lanes: readonly Lane[], marks: Parameters<typeof createMarks>[0] = []): void {
    if (this.numbers) {
      this.numbers.removeFromParent();
      for (const o of this.numbers.children as T.Mesh[]) {
        const m = o.material as T.MeshBasicMaterial;
        m.map?.dispose();
        m.dispose();
        o.geometry.dispose();
      }
      this.numbers = null;
    }
    if (marks.length) this.scene.add((this.numbers = createMarks(marks, this.night)));
    if (this.lanes) {
      this.lanes.removeFromParent();
      this.lanes.geometry.dispose();
      (this.lanes.material as T.Material).dispose();
      this.lanes = null;
    }
    if (!lanes.length) return;
    this.lanes = createLanes(lanes, this.night);
    this.scene.add(this.lanes);
  }

  /** Aplica a luz de um clima. A direção do sol não muda aqui: a sombra e o céu dependem dela. */
  light(a: Omit<Atmosphere, 'light'>): void {
    this.sun.color.set(a.lightColor);
    this.sun.intensity = a.lightPower;
    this.ambient.color.set(a.sky);
    this.ambient.groundColor.set(a.ground);
    this.ambient.intensity = a.skyPower;
    this.scene.environmentIntensity = a.environment;
    this.renderer.toneMappingExposure = a.exposure;
    this.vivid.value = a.saturation;
    if (this.glow) this.glow.strength.value = a.bloom;
  }

  switches(on: EffectSwitches): void {
    if (this.glow) this.glow.strength.value = on.bloom ? this.world.atmosphere.bloom : 0;
    this.scene.traverse((o) => {
      if (o.name === 'halo') o.visible = on.halos;
    });
    this.sun.shadow.intensity = on.shadow ? 1 : 0;
    this.world.mirror(this.camera, on.reflection);
    this.sparks.mesh.visible = on.particles;
    this.smoke.mesh.visible = on.particles && this.smoke.level !== 'desligada';
  }

  compile(): Promise<unknown> {
    return this.image.compileAsync(this.renderer);
  }

  private finish(color: T.Node<'vec4'>): T.Node {
    return saturation(this.glow ? color.add(this.glow) : color, this.vivid);
  }

  /** Troca entre a imagem normal e a com desfoque. Sem ele, o custo é zero. */
  smear(on: boolean, dt: number, cut: boolean): void {
    if (on) this.blur.frame(this.camera, this.car.root, dt, cut);
    const { image } = this;
    if (on)
      this.blurred ??= this.finish(
        this.blur.apply(image.getTextureNode('output'), image.getTextureNode('depth')),
      );
    const node = on ? this.blurred! : this.plain;
    if (this.pipeline.outputNode === node) return;
    this.pipeline.outputNode = node;
    this.pipeline.needsUpdate = true;
  }

  render(heading: number, seconds: number): void {
    const p = this.car.root.position;
    this.world.update(this.camera.position, p.x, p.z, heading, seconds);
    const { target } = this.sun;
    const { light } = this.world.atmosphere;
    shadowCenter(target.position.set(p.x, 0, p.z), light, SHADOW, this.sun.shadow.mapSize.x);
    this.sun.position.copy(light).multiplyScalar(120).add(target.position);
    this.sun.shadow.needsUpdate = this.sun.castShadow;
    this.pipeline.render();
  }

  dispose(): void {
    this.pipeline.dispose();
    this.glow?.dispose();
    this.image.dispose();
    this.smoke.dispose();
    this.sparks.dispose();
    this.marks.dispose();
    this.sun.dispose();
    this.world.dispose();
    this.scene.environment = null;
    this.scene.clear();
  }
}

/** Dono do renderizador, do carro e da câmera. Só lê estados da simulação. */
export class GameView {
  readonly camera: ChaseCamera;
  readonly backend: Backend;
  readonly problems: string[] = [];
  private readonly ghost: Ghost;
  private readonly timer: T.GPUTimer;
  private readonly onResize = (): void => this.resize();
  private scene: Scene;
  /** Última cena usada antes da atual: voltar a ela não refaz nem recompila o cenário. */
  private parked: Scene | null = null;
  /** Desfoque de movimento, só para o replay. */
  motionBlur = false;
  private jumped = true;
  /** Criada na primeira vez que a tela de Ajustes mostra o carro. */
  private garage: Garage | null = null;
  /** Câmera do modo foto; nula fora dele. */
  private free: FreeCamera | null = null;
  /** Relógio do que se move sozinho na cena (s), e a última leitura do relógio do navegador (ms). */
  private seconds = 0;
  private seen = performance.now();

  private constructor(
    private readonly renderer: T.WebGPURenderer,
    private readonly o: ViewOptions,
    private readonly car: CarModel,
    private readonly surfaces: Surfaces,
  ) {
    this.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl';
    this.camera = new ChaseCamera(new T.PerspectiveCamera(58, 1, 0.15, 2200));
    this.ghost = new Ghost(car.outline);
    this.timer = new T.GPUTimer(renderer);
    this.scene = this.build(o.track, o.weather ?? 'seco');
    this.resize();
    window.addEventListener('resize', this.onResize);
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
    const [car, surfaces] = await Promise.all([
      CarModel.load(CAR_ASSET, o.dims, o.frontWeight),
      loadSurfaces(renderer, o.quality),
    ]);
    const view = new GameView(renderer, o, car, surfaces);
    renderer.onDeviceLost = (info: { message?: string }): void => {
      view.problems.push(`Placa de vídeo parou de responder: ${info.message ?? 'sem detalhes'}`);
    };
    return view;
  }

  private build(track: TrackDef, weather: Weather): Scene {
    this.camera.setObstacles(track.solids);
    return new Scene(
      this.renderer,
      this.o.quality,
      track,
      weather,
      this.camera.camera,
      this.car,
      this.surfaces,
      this.ghost,
      this.o.dims.cgHeight,
      this.smokeNow,
      shadowLevel(this.o.shadow ?? 'auto', this.o.quality),
    );
  }

  /** Troca de área ou clima sem recarregar o carro. Chame `warmUp` e `teleported` em seguida. */
  change(track: TrackDef, weather: Weather): void {
    const old = this.scene;
    const back = this.parked;
    old.leave();
    // Os materiais dos dois continuam valendo; só a parte ligada à cena antiga é solta
    this.car.release();
    this.ghost.dispose();
    this.parked = null;
    if (back?.track === track && back.weather === weather) {
      this.camera.setObstacles(track.solids);
      this.scene = back;
      back.enter();
      back.puff(this.smokeNow);
    } else {
      back?.dispose();
      if (!this.o.keepLast) old.dispose();
      this.scene = this.build(track, weather);
    }
    if (this.o.keepLast) this.parked = old;
  }

  /** Vale na hora. A sombra não: ela muda todos os materiais e só é lida ao criar a `GameView`. */
  setSmoke(choice: DetailChoice): void {
    this.o.smoke = choice;
    this.scene.puff(this.smokeNow);
  }
  /** Vale no próximo quadro. */
  setSharpness(choice: Sharpness): void {
    if (choice === (this.o.sharpness ?? 'auto')) return;
    this.o.sharpness = choice;
    this.resize();
  }
  private get smokeNow(): Detail {
    return smokeLevel(this.o.smoke ?? 'auto', this.o.quality, this.o.touch ?? false);
  }

  /** Só para a página de desenvolvimento: comparar a cena com e sem cada efeito. */
  switches(on: EffectSwitches): void {
    this.scene.switches(on);
  }

  /** Só para a página de desenvolvimento: experimentar outra luz. */
  light(a: Partial<Atmosphere>): void {
    this.scene.light({ ...this.scene.world.atmosphere, ...a });
  }

  /** Pinta no chão as faixas por onde passar; uma lista vazia apaga. Trocar de área também apaga. */
  paintLanes(lanes: readonly Lane[], marks?: Parameters<Scene['paint']>[1]): void {
    this.scene.paint(lanes, marks);
  }

  private resize(): void {
    const [w, h] = this.o.size ?? [window.innerWidth, window.innerHeight];
    const { sharpness = 'auto', quality } = this.o;
    this.renderer.setPixelRatio(
      this.o.size ? 1 : pixelRatio(sharpness, quality, w, h, window.devicePixelRatio),
    );
    this.renderer.setSize(w, h, !this.o.size);
    this.camera.camera.aspect = w / h;
    this.camera.camera.updateProjectionMatrix();
  }

  /** Compila os materiais antes de liberar o controle, para não engasgar na primeira curva. */
  async warmUp(s: CarSnapshot, props: Float32Array): Promise<void> {
    // O fantasma entra uma vez na conta para também sair compilado
    this.ghost.show(s);
    this.pose(s, s, 1, props, 0, false, 0);
    // Primeiro em paralelo, na placa; o desenho seguinte só completa sombra e reflexo
    await this.scene.compile();
    this.draw(s, s, 1, props, 0, false, 0);
    this.ghost.hide();
  }

  /** Só a câmera mudou de lugar: o próximo quadro não deixa rastro. */
  cut(heading: number): void {
    this.camera.snap(heading);
    this.jumped = true;
  }

  /** O carro mudou de lugar de repente. */
  teleported(heading: number): void {
    this.scene.marks.lift();
    this.scene.smoke.clear();
    this.scene.sparks.clear();
    this.cut(heading);
  }

  /** Amplia na tela a inclinação da carroceria. */
  lean(on: boolean): void {
    this.car.lean = on;
  }

  /** Chamar sempre que o ajuste mudar: rodas no chão e carroceria no lugar. */
  fit(frontWeight: number, cgHeight: number): void {
    this.car.fit(frontWeight, cgHeight);
  }

  /** Mostra um segundo carro translúcido neste estado, para a comparação A/B. */
  showGhost(s: CarSnapshot, frontWeight: number): void {
    this.ghost.show(s, this.car.shiftFor(frontWeight));
  }
  hideGhost(): void {
    this.ghost.hide();
  }

  /** Marcas de pneu usam todo passo da física que chega aqui, para não falhar em FPS baixo. */
  mark(s: CarSnapshot): void {
    this.scene.marks.update(s);
  }

  draw(...at: Parameters<GameView['pose']>): void {
    this.pose(...at);
    this.scene.smear(this.motionBlur, at[6], this.jumped);
    this.jumped = false;
    this.scene.render(at[1].heading, this.tick());
  }

  openGarage(): void {
    this.garage ??= new Garage(this.car.root, this.o.dims, this.backend);
    this.garage.open();
    this.scene.smoke.clear();
    this.scene.sparks.clear();
  }
  /** Depois disto, chame `fit` e `teleported`. */
  closeGarage(): void {
    this.garage?.close();
  }
  turnGarage(yaw: number, pitch: number): void {
    this.garage?.turn(yaw, pitch);
  }
  /** Carro parado com as peças em destaque. Devolve verdadeiro enquanto a câmera anda. */
  drawGarage(s: CarSnapshot, look: GarageLook, props: Float32Array, dt: number): boolean {
    this.car.update(s, s, 1);
    this.scene.world.cones.update(props);
    this.scene.smoke.update(s, 0);
    this.scene.sparks.update(s, 0);
    const moving = this.garage!.update(look, s.position.y, this.camera.camera, this.scene.track.solids, dt);
    this.scene.smear(false, 0, true);
    this.scene.render(s.heading, this.tick());
    return moving;
  }

  /** Solta a câmera de onde ela está agora. O próximo `draw` já usa a câmera livre. */
  startPhoto(): void {
    this.free = new FreeCamera(this.camera.camera, this.car.root.position, this.scene.track.solids);
  }
  /** A câmera do jogo volta ao lugar no próximo `draw`: ela não foi tocada. */
  endPhoto(): void {
    this.free = null;
    this.jumped = true;
  }
  /** Uma vez por quadro no modo foto. Devolve verdadeiro se a câmera andou. */
  fly(c: FlyControls, dt: number): boolean {
    return this.free?.update(c, dt) ?? false;
  }
  get photo(): FreeCamera | null {
    return this.free;
  }
  /**
   * Copia a imagem de `draw`, em resolução maior que a da tela quando ela é pequena. Desenho e cópia ficam na mesma
   * tarefa: o navegador apaga o conteúdo do canvas depois de mostrá-lo.
   * Chamar no lugar do desenho do quadro: o three só redesenha a cena uma vez por quadro, e uma segunda chamada
   * esticaria a imagem pequena em vez de desenhar a grande.
   */
  capture(draw: () => void): HTMLCanvasElement {
    const { renderer } = this;
    const from = renderer.domElement;
    const ratio = renderer.getPixelRatio();
    const most = this.o.touch ? PHOTO.touch : PHOTO.desktop;
    const grow = this.o.size ? 1 : Math.max(1, most / Math.max(from.width, from.height));
    const copy = document.createElement('canvas');
    try {
      if (grow > 1) renderer.setPixelRatio(ratio * grow);
      draw();
      copy.width = from.width;
      copy.height = from.height;
      const to = copy.getContext('2d', { alpha: false });
      if (!to) throw new Error('sem memória para a imagem');
      to.drawImage(from, 0, 0);
    } finally {
      if (grow > 1) {
        renderer.setPixelRatio(ratio);
        draw();
      }
    }
    return copy;
  }

  /** O modo foto congela também o vento, o público e o mar; ao sair, eles seguem de onde pararam. */
  private tick(): number {
    const now = performance.now();
    if (!this.free) this.seconds += (now - this.seen) / 1000;
    this.seen = now;
    return this.seconds;
  }

  /** Carro, cones, efeitos e câmera no lugar, sem desenhar. */
  private pose(
    a: CarSnapshot,
    b: CarSnapshot,
    k: number,
    props: Float32Array,
    look: number,
    back: boolean,
    dt: number,
  ): void {
    this.car.update(a, b, k);
    this.scene.world.cones.update(props);
    this.scene.smoke.update(b, dt);
    this.scene.sparks.update(b, dt);
    if (!this.free) this.camera.update(this.car.root, b, look, back, dt);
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
  /** Objetos vivos na placa de vídeo, para conferir vazamento. */
  get memory(): {
    geometries: number;
    textures: number;
    programs: number;
    uniforms: number;
    bytes: number;
  } {
    const { attributes, indexAttributes, textures, programs, uniformBuffers, total } =
      this.renderer.info.memory;
    return {
      geometries: attributes + indexAttributes,
      textures,
      programs,
      uniforms: uniformBuffers,
      bytes: total,
    };
  }

  /** Solta a placa de vídeo inteira. A tela pode ser usada por outra `GameView` depois. */
  async dispose(): Promise<void> {
    window.removeEventListener('resize', this.onResize);
    this.scene.leave();
    this.scene.dispose();
    this.parked?.dispose();
    this.ghost.dispose();
    this.garage?.dispose();
    this.car.dispose();
    for (const map of Object.values(this.surfaces)) map.dispose();
    await this.renderer.dispose();
  }
}
