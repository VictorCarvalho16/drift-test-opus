// Página de desenvolvimento, fora do build: npx vite --port 5199, depois /dev/world.html
// ?fixo congela mar, facho e sorteios, para duas capturas da mesma cena saírem iguais
// __mundo.scene('A') abre uma cena de docs/VISUAL_SPEC.md; __mundo.only({ bloom: false }) desliga um efeito
// ?area=farol|patio &clima=seco|molhado &q=alto|medio|baixo &backend=webgl|webgpu
import { Object3D, type Quaternion, type Vector3 } from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  createSnapshot,
  neutralControls,
  neutralInput,
  radToDeg,
  type Backend,
  type DetailChoice,
  type Sharpness,
  type DriverInput,
  type Pose,
  type Quality,
  type Weather,
} from '../src/contracts';
import { GameView, type CameraMode } from '../src/render';
import { CAR, DriverAssist, DT, Simulation } from '../src/sim';
import { DEMO_ASSISTS, RouteLine } from '../src/modes';
import { FAROL, PATIO } from '../src/world';
import { wetRoute, WET_ROUTE } from './wet-route';

const q = new URLSearchParams(location.search);
const frozen = q.has('fixo');
if (frozen) performance.now = () => 20_000;
/** Sorteio repetível: as partículas nascem iguais em toda captura. */
const reseed = (): void => {
  if (!frozen) return;
  let n = 7;
  Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
};
reseed();
let weather = (q.get('clima') ?? 'seco') as Weather;
/** Cenas de teste da especificação visual: ponto no eixo (m), clima, velocidade (m/s) e tempo andando (s). */
const SCENES = {
  A: { s: 152, weather: 'seco', speed: 14, seconds: 0.5, input: { throttle: 0.4 } },
  B: { s: 0, weather: 'molhado', speed: 6, seconds: 1.5, input: { throttle: 1 } },
  C: { s: 205, weather: 'molhado', speed: 13, seconds: 0.5, input: { throttle: 0.5 } },
  D: { s: 280, weather: 'molhado', speed: 12, seconds: 0.5, input: { throttle: 0.3 } },
} as const;
const ALL = { bloom: true, halos: true, shadow: true, reflection: true, particles: true };
/** A luz do seco antes da VIS-01, para comparar: `__mundo.light(__mundo.before)`. */
const BEFORE = { lightPower: 5.6, sky: '#8aa0c8', ground: '#6b5a4a', skyPower: 0.4, environment: 0.62 };
const areas = { farol: FAROL, patio: PATIO };
let track = areas[(q.get('area') ?? 'farol') as keyof typeof areas];
await RAPIER.init();
const make = (): Promise<GameView> =>
  GameView.create({
    canvas: document.getElementById('view') as HTMLCanvasElement,
    quality: (q.get('q') ?? 'alto') as Quality,
    backend: (q.get('backend') ?? 'webgl') as Backend,
    track,
    weather,
    keepLast: true,
    smoke: (q.get('fumaca') ?? 'auto') as DetailChoice,
    shadow: (q.get('sombra') ?? 'auto') as DetailChoice,
    sharpness: (q.get('nitidez') ?? 'auto') as Sharpness,
    dims: {
      wheelbase: CAR.wheelbase,
      track: CAR.track,
      wheelRadius: CAR.wheelRadius,
      cgHeight: CAR.cgHeight,
    },
    frontWeight: BASE_SETUP.frontWeight,
  });
let view = await make();
let sim = new Simulation(RAPIER, track, BASE_SETUP, track.spawn, 0, 1, weather);
const car = createSnapshot();
sim.read(car);
await view.warmUp(car, sim.props);
view.teleported(car.heading);
const draw = (dt = 0): void => {
  // O three só refaz a cena quando o quadro do navegador muda; aqui vários desenhos cabem em um
  const renderer = view['renderer'] as unknown as {
    _nodes: { nodeFrame: { update(): void } };
    info: { reset(): void };
  };
  renderer._nodes.nodeFrame.update();
  renderer.info.reset();
  view.draw(car, car, 1, sim.props, 0, false, dt);
};
draw();

/** Posição do carro para a câmera acompanhar sem desenhar. */
const body = new Object3D();
const anchor = (): Object3D => {
  body.position.copy(car.position as Vector3);
  body.quaternion.copy(car.rotation as Quaternion);
  return body;
};

const api = {
  before: BEFORE,
  /** Coloca o carro numa pose, anda `steps` passos da física e desenha. */
  go(pose: Pose, speed = 0, steps = 0, input: Partial<DriverInput> = {}, mode: CameraMode = 'perseguicao') {
    Reflect.deleteProperty(view.camera, 'update');
    sim.reset(BASE_SETUP, pose, speed, input.gear ?? 1, weather);
    sim.read(car);
    view.teleported(pose.heading);
    view.camera['fov'] = 58;
    view.camera.mode = mode;
    const command = { ...neutralInput(), ...input };
    for (let i = 0; i < steps; i++) {
      sim.step(command);
      sim.read(car);
      view.mark(car);
      if (i % 4 === 3) draw(1 / 60);
    }
    draw();
    return view.stats;
  },
  /** Piloto simples com as ajudas do iniciante: puxa o freio de mão e segura o drift em volta de 32 graus. */
  drift(
    pose: Pose,
    speed: number,
    seconds: number,
    side: 1 | -1,
    mode: CameraMode = 'perseguicao',
    gear = 2,
  ) {
    sim.reset(BASE_SETUP, pose, speed, gear, weather);
    sim.read(car);
    Reflect.deleteProperty(view.camera, 'update');
    view.teleported(pose.heading);
    view.camera['fov'] = 58;
    view.camera.mode = mode;
    const help = new DriverAssist();
    const raw = neutralControls();
    const steps = Math.round(seconds / DT);
    for (let i = 0; i < steps; i++) {
      const a = radToDeg(car.driftAngle) * side;
      raw.handbrake = i * DT < 0.35 ? 1 : 0;
      raw.throttle = raw.handbrake ? 0 : 1;
      raw.steer = a < 30 ? side : a > 36 ? -side : 0;
      sim.step(help.update(raw, car, BASE_SETUP, ASSIST_PRESETS.iniciante, DT));
      sim.read(car);
      view.mark(car);
      if (i % 8 === 7 && steps - i < 420) draw(8 * DT);
      else if (i % 8 === 7) view.camera.update(anchor(), car, 0, false, 8 * DT);
    }
    draw();
    return {
      angle: radToDeg(car.driftAngle),
      speed: car.speed,
      x: car.position.x,
      z: car.position.z,
      hits: car.body.hits,
    };
  },
  /**
   * Percurso repetível da cena C no molhado (VIS-00). `until` para no ponto do eixo pedido, para a foto;
   * `each` recebe cada quadro desenhado. Abra a cena C antes.
   */
  route(until: number = WET_ROUTE.to, each?: (frame: number) => void) {
    const r = wetRoute();
    const line = new RouteLine(FAROL.route!);
    Reflect.deleteProperty(view.camera, 'update');
    sim.reset(BASE_SETUP, r.start, WET_ROUTE.speed, WET_ROUTE.gear, weather);
    sim.read(car);
    view.teleported(car.heading);
    view.camera['fov'] = 58;
    line.locate(car.position.x, car.position.z);
    const help = new DriverAssist();
    const raw = neutralControls();
    let steps = 0;
    let frames = 0;
    while (line.s < until && steps++ < 20 / DT && r.control(car, raw)) {
      sim.step(help.update(raw, car, BASE_SETUP, DEMO_ASSISTS, DT));
      sim.read(car);
      view.mark(car);
      line.follow(car.position.x, car.position.z);
      if (steps % 4) continue;
      // Sem ninguém olhando, só o último segundo é desenhado: basta para fumaça e marcas
      if (each || until - line.s < 14) draw(4 * DT);
      else view.camera.update(anchor(), car, 0, false, 4 * DT);
      each?.(frames++);
    }
    draw();
    return { s: line.s, angle: radToDeg(car.driftAngle), hits: car.body.hits, frames };
  },
  /** Pose no eixo do circuito, a `s` metros da largada. */
  pose(s: number, lat = 0, turn = 0): Pose {
    const r = FAROL.route!;
    let d = 0;
    let i = 0;
    while (i < r.length - 1 && d < s) d += Math.hypot(r[i + 1].x - r[i].x, r[i + 1].z - r[i++].z);
    const a = r[i];
    const b = r[(i + 1) % r.length];
    const h = Math.atan2(b.x - a.x, b.z - a.z);
    return { x: a.x + Math.cos(h) * lat, z: a.z - Math.sin(h) * lat, heading: h + turn };
  },
  /** Câmera livre, para olhar o cenário de qualquer ponto. */
  look(from: [number, number, number], to: [number, number, number], fov = 55) {
    view.camera.update = () => {
      const c = view.camera.camera;
      c.up.set(0, 1, 0);
      c.fov = fov;
      c.updateProjectionMatrix();
      c.position.set(...from);
      c.lookAt(...to);
    };
    draw();
    return view.stats;
  },
  ghost(s: number, lat: number, turn: number) {
    const other = new Simulation(RAPIER, track, BASE_SETUP, api.pose(s, lat, turn));
    const shot = createSnapshot();
    other.read(shot);
    other.dispose();
    view.showGhost(shot, BASE_SETUP.frontWeight);
    draw();
  },
  /** Abre uma cena da especificação, no clima dela ou em outro. */
  async scene(name: keyof typeof SCENES, other?: Weather) {
    const c = SCENES[name];
    await api.change('farol', other ?? c.weather);
    reseed();
    return api.go(api.pose(c.s), c.speed, Math.round(c.seconds / DT), { gear: 2, ...c.input });
  },
  /** Um quadro com o carro andando e o desfoque do replay ligado ou não. */
  blur(on: boolean, dt = 1 / 60) {
    view.motionBlur = on;
    draw(dt);
    for (let i = 0; i < Math.round(dt / DT); i++) {
      sim.step({ ...neutralInput(), gear: 2, throttle: 0.5 });
      sim.read(car);
    }
    draw(dt);
    view.motionBlur = false;
  },
  /** Liga e desliga efeitos; o que não for citado volta a ligar. */
  only(on: Partial<typeof ALL>) {
    view.switches({ ...ALL, ...on });
    draw();
  },
  /** Experimenta outra luz, em cima da que o jogo usa: `light({ exposure: 1.1 })`.  */
  light(a: Parameters<GameView['light']>[0]) {
    view.light(a);
    draw();
  },
  async change(area: keyof typeof areas, next: Weather) {
    track = areas[area];
    weather = next;
    view.change(track, weather);
    sim.dispose();
    sim = new Simulation(RAPIER, track, BASE_SETUP, track.spawn, 0, 1, weather);
    sim.read(car);
    await view.warmUp(car, sim.props);
    draw();
    return view.memory;
  },
  async recreate() {
    await view.dispose();
    view = await make();
    await view.warmUp(car, sim.props);
    draw();
    return { ...view.memory, backend: view.backend };
  },
  draw,
  /** `view().stats` só vale depois de um quadro de animação: o three zera a contagem ali. */
  view: () => view,
};
export type DevApi = typeof api;
Object.assign(globalThis, { __mundo: api });
