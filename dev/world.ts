// Página de desenvolvimento, fora do build: npx vite --port 5199, depois /dev/world.html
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
  type DriverInput,
  type Pose,
  type Quality,
  type Weather,
} from '../src/contracts';
import { GameView, type CameraMode } from '../src/render';
import { CAR, DriverAssist, DT, Simulation } from '../src/sim';
import { FAROL, PATIO } from '../src/world';

const q = new URLSearchParams(location.search);
const areas = { farol: FAROL, patio: PATIO };
let track = areas[(q.get('area') ?? 'farol') as keyof typeof areas];
await RAPIER.init();
const make = (): Promise<GameView> =>
  GameView.create({
    canvas: document.getElementById('view') as HTMLCanvasElement,
    quality: (q.get('q') ?? 'alto') as Quality,
    backend: (q.get('backend') ?? 'webgl') as Backend,
    track,
    weather: (q.get('clima') ?? 'seco') as Weather,
    dims: {
      wheelbase: CAR.wheelbase,
      track: CAR.track,
      wheelRadius: CAR.wheelRadius,
      cgHeight: CAR.cgHeight,
    },
    frontWeight: BASE_SETUP.frontWeight,
  });
let view = await make();
let sim = new Simulation(RAPIER, track, BASE_SETUP);
const car = createSnapshot();
sim.read(car);
await view.warmUp(car, sim.props);
view.teleported(car.heading);
const draw = (dt = 0): void => view.draw(car, car, 1, sim.props, 0, false, dt);
draw();

/** Posição do carro para a câmera acompanhar sem desenhar. */
const body = new Object3D();
const anchor = (): Object3D => {
  body.position.copy(car.position as Vector3);
  body.quaternion.copy(car.rotation as Quaternion);
  return body;
};

const api = {
  /** Coloca o carro numa pose, anda `steps` passos da física e desenha. */
  go(pose: Pose, speed = 0, steps = 0, input: Partial<DriverInput> = {}, mode: CameraMode = 'perseguicao') {
    Reflect.deleteProperty(view.camera, 'update');
    sim.reset(BASE_SETUP, pose, speed, input.gear ?? 1);
    sim.read(car);
    view.teleported(pose.heading);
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
    sim.reset(BASE_SETUP, pose, speed, gear);
    sim.read(car);
    Reflect.deleteProperty(view.camera, 'update');
    view.teleported(pose.heading);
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
  async change(area: keyof typeof areas, weather: Weather) {
    track = areas[area];
    view.change(track, weather);
    sim.dispose();
    sim = new Simulation(RAPIER, track, BASE_SETUP);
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
