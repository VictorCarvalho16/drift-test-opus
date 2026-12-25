import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  createSnapshot,
  neutralControls,
  radToDeg,
  type AssistPreset,
  type CarSnapshot,
  type SetupParams,
} from '../contracts';
import { CarSound, SOUND_CREDITS } from '../audio';
import { Input, type TapAction } from '../input';
import { CAR_ASSET, GameView } from '../render';
import { CAR, cgHeight, DriverAssist, DT, Simulation } from '../sim';
import { describeSetup, Hud, isTouch, renderMenu, TouchPad, type MenuActions, type MenuState } from '../ui';
import '../ui/style.css';
import { PATIO } from '../world';
import { BENCH_STEPS, Benchmark, benchResults, benchSummary, clearBench } from './benchmark';
import { load, save } from './storage';

const MAX_FRAME = 0.1;
const query = new URLSearchParams(location.search);
const benchStep = query.has('bench') ? Number(query.get('bench')) : null;
const benchDone = benchStep !== null && benchStep >= BENCH_STEPS.length;
const menuRoot = document.getElementById('menu')!;
const touch = isTouch();
const saved = load(touch);
document.body.classList.toggle('touch', touch);
menuRoot.textContent = '';

const menu: MenuState = {
  screen: 'carregando',
  tab: 'ajustes',
  message: 'Carregando o pátio…',
  draft: { ...saved.setup },
  applied: saved.setup,
  previous: saved.previous,
  preset: matchPreset(),
  assists: saved.assists,
  options: saved.options,
  run: { maxAngle: 0, bandSeconds: 0, throttleCut: null },
  credit: `${CAR_ASSET.credit} ${SOUND_CREDITS}`,
  activeBackend: saved.options.backend,
  touch,
  canBenchmark: window.self === window.top,
};

function matchPreset(): AssistPreset | null {
  const same = (p: AssistPreset): boolean =>
    JSON.stringify(ASSIST_PRESETS[p]) === JSON.stringify(saved.assists);
  return (Object.keys(ASSIST_PRESETS) as AssistPreset[]).find(same) ?? null;
}
function persist(): void {
  Object.assign(saved, {
    setup: menu.applied,
    previous: menu.previous,
    assists: menu.assists,
    options: menu.options,
  });
  save(saved);
}
let actions: MenuActions;
const paint = (): void => renderMenu(menuRoot, menu, actions);
const errors: string[] = [];
function fail(message: string): void {
  errors.push(message);
  Object.assign(menu, { screen: 'erro', message });
  paint();
}

async function boot(): Promise<void> {
  const bench =
    benchStep !== null && !benchDone ? new Benchmark(benchStep, Number(query.get('escala') ?? 1)) : null;
  const [backend, quality] = bench ? BENCH_STEPS[benchStep!] : [menu.options.backend, menu.options.quality];
  const setup = (): SetupParams => (bench ? BASE_SETUP : menu.applied);
  const w = Number(query.get('w'));
  const h = Number(query.get('h'));

  await RAPIER.init();
  const sim = new Simulation(RAPIER, PATIO, setup());
  const view = await GameView.create({
    canvas: document.getElementById('view') as HTMLCanvasElement,
    quality,
    backend,
    track: PATIO,
    dims: {
      wheelbase: CAR.wheelbase,
      track: CAR.track,
      wheelRadius: CAR.wheelRadius,
      cgHeight: CAR.cgHeight,
    },
    frontWeight: BASE_SETUP.frontWeight,
    ...(w > 0 && h > 0 ? { size: [w, h] as [number, number] } : {}),
  });
  const driver = new DriverAssist();
  const raw = neutralControls();
  const sound = new CarSound();
  // Sem som o jogo continua: só avisa
  const soundReady = sound.prepare().then(
    () => true,
    (e: unknown) => {
      console.warn('som', e);
      return false;
    },
  );
  const hud = new Hud(document.getElementById('hud')!);
  let prev: CarSnapshot = createSnapshot();
  let cur: CarSnapshot = createSnapshot();
  let running = false;
  let muted = false;
  let acc = 0;
  let flipped = 0;
  let cutSum = 0;
  let cutTime = 0;
  menu.activeBackend = view.backend;

  const input = new Input(onTap);
  const pad = touch
    ? new TouchPad(document.getElementById('touch')!, { hold: (a) => input.hold(a), tap: onTap })
    : null;

  function restart(newRun: boolean): void {
    sim.reset(setup());
    driver.reset();
    sim.read(prev);
    sim.read(cur);
    acc = flipped = 0;
    view.fit(setup().frontWeight, cgHeight(setup()));
    view.teleported(cur.heading);
    if (newRun) {
      cutSum = cutTime = 0;
      menu.run = { maxAngle: 0, bandSeconds: 0, throttleCut: null };
    }
    hud.setup(describeSetup(setup()));
  }
  function applyOptions(): void {
    view.camera.calm = menu.options.calm;
    hud.scale(menu.options.hudScale);
    sound.setVolume(muted ? 0 : menu.options.volume);
  }
  function drive(): void {
    menu.screen = 'nenhuma';
    running = input.driving = true;
    input.release();
    hud.show(true);
    pad?.show(true);
    (document.activeElement as HTMLElement | null)?.blur();
    paint();
  }
  function open(tab: MenuState['tab']): void {
    running = input.driving = false;
    input.release();
    hud.show(false);
    pad?.show(false);
    menu.run.throttleCut = cutTime > 1 ? cutSum / cutTime : null;
    Object.assign(menu, { screen: 'menu', tab, draft: { ...menu.applied } });
    paint();
  }
  function change(next: SetupParams): void {
    menu.previous = menu.applied;
    menu.applied = next;
    menu.draft = { ...next };
    persist();
    restart(true);
    drive();
    hud.toast(`Ajuste aplicado: ${describeSetup(next)}`);
  }
  function onTap(a: TapAction): void {
    if (
      bench ||
      menu.screen === 'inicio' ||
      menu.screen === 'erro' ||
      menu.screen === 'medicao' ||
      menu.screen === 'carregando'
    )
      return;
    if (a === 'pause' || a === 'lab') {
      if (running) open(a === 'lab' ? 'ajustes' : menu.tab);
      else drive();
    } else if (a === 'reset') restart(false);
    else if (a === 'camera') {
      const names = { perseguicao: 'Câmera atrás do carro', capo: 'Câmera no capô', aerea: 'Câmera do alto' };
      hud.toast(names[view.camera.next()], 1.5);
      view.camera.snap(cur.heading);
    } else if (a === 'telemetry') hud.toggleDetails();
    else if (a === 'mute') {
      muted = !muted;
      applyOptions();
      hud.toast(muted ? 'Som desligado' : 'Som ligado', 1.5);
    }
  }

  actions = {
    start() {
      persist();
      sound.start();
      drive();
      hud.toast(
        !hasSound
          ? 'O som não carregou. O jogo segue mudo.'
          : touch
            ? 'Segure Acelerar; ◀ e ▶ viram'
            : 'W acelera, A e D viram, Espaço é o freio de mão',
        6,
      );
    },
    resume() {
      sound.start();
      drive();
    },
    tab(t) {
      menu.tab = t;
      paint();
    },
    draft(p) {
      menu.draft = { ...menu.draft, ...p };
      paint();
    },
    apply: () => change({ ...menu.draft }),
    swapPrevious: () => menu.previous && change(menu.previous),
    restoreBase() {
      menu.draft = { ...BASE_SETUP };
      paint();
    },
    preset(p) {
      menu.assists = { ...ASSIST_PRESETS[p] };
      menu.preset = p;
      persist();
      paint();
    },
    assist(id, on) {
      menu.assists = { ...menu.assists, [id]: on };
      persist();
      menu.preset = matchPreset();
      paint();
    },
    option(o) {
      menu.options = { ...menu.options, ...o };
      persist();
      applyOptions();
      paint();
    },
    reload: () => location.reload(),
    benchmark() {
      clearBench();
      location.search = '?bench=0';
    },
    copy: () => void navigator.clipboard.writeText(JSON.stringify(benchResults(), null, 1)),
    leaveBenchmark: () => (location.search = ''),
  };

  function tick(): void {
    [prev, cur] = [cur, prev];
    if (bench) bench.drive(raw, prev);
    const command = driver.update(raw, prev, setup(), bench ? ASSIST_PRESETS.iniciante : menu.assists, DT);
    input.consumeShift(raw);
    sim.step(command);
    sim.read(cur);
    view.mark(cur);
    const a = Math.abs(radToDeg(cur.driftAngle));
    if (a > 10 && a < 90 && cur.speed > 4) {
      menu.run.maxAngle = Math.max(menu.run.maxAngle, a);
      if (a >= 20 && a <= 45) menu.run.bandSeconds += DT;
      if (raw.throttle > 0) {
        cutTime += DT;
        cutSum += (DT * driver.report.throttleCut) / raw.throttle;
      }
    }
    // Eixo vertical do carro quase deitado
    const q = cur.rotation;
    flipped = 1 - 2 * (q.x * q.x + q.z * q.z) < 0.3 ? flipped + DT : 0;
  }

  let last = performance.now();
  let failed = false;
  function frame(now: number): void {
    if (failed) return;
    requestAnimationFrame(frame);
    const real = now - last;
    last = now;
    const begin = performance.now();
    const dt = Math.min(MAX_FRAME, real / 1000);
    if (!bench) input.poll(raw);
    if (running) {
      acc += dt;
      while (acc >= DT) {
        acc -= DT;
        tick();
      }
      if (flipped > 1.5)
        hud.toast(
          `O carro capotou. ${touch ? 'Toque em Largada para recomeçar' : 'Aperte R para voltar à largada'}.`,
        );
    }
    const draw = (): void =>
      view.draw(prev, cur, acc / DT, sim.props, input.look, input.lookBack, running ? dt : 0);
    if (bench?.wantsGpu) view.measureGpu(draw, bench.gpuTime);
    else draw();
    if (running) hud.update(cur, raw, driver.report, dt);
    sound.update(cur, running);
    if (view.problems.length && !bench) {
      failed = true;
      running = false;
      fail(`${view.problems[0]}. Se acontecer de novo, escolha WebGL 2 em Opções.`);
      return;
    }
    if (bench?.frame(real, performance.now() - begin)) {
      failed = true;
      bench.finish(view);
      location.search = `?${new URLSearchParams({ ...Object.fromEntries(query), bench: String(benchStep! + 1) })}`;
    }
  }

  restart(true);
  applyOptions();
  hud.keys('O ajustes · C câmera · R largada · P pausa');
  await view.warmUp(cur, sim.props);
  const hasSound = await soundReady;
  const leave = (): void => {
    if (running && !bench && !query.has('sempausa')) open(menu.tab);
  };
  window.addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => document.hidden && leave());
  if (bench) {
    running = true;
    hud.show(true);
    hud.toast(
      `Medindo ${benchStep! + 1} de ${BENCH_STEPS.length}: ${backend}, qualidade ${quality}. Não troque de janela.`,
      60,
    );
    menu.screen = 'nenhuma';
  } else if (benchDone) Object.assign(menu, { screen: 'medicao', message: benchSummary(benchResults()) });
  else menu.screen = 'inicio';
  paint();
  last = performance.now();
  requestAnimationFrame(frame);
  // Leitura para os testes de ponta a ponta
  Object.assign(globalThis, {
    __jogo: {
      estado: () => cur,
      erros: errors,
      problemas: view.problems,
      ajuste: () => menu.applied,
      estatisticas: () => view.stats,
      som: () => sound.bank,
    },
  });
}

actions = { reload: () => location.reload() } as MenuActions;
window.addEventListener('error', (e) => errors.push(e.message));
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
paint();
boot().catch((e: unknown) => {
  console.error(e);
  fail(`Não foi possível abrir o jogo: ${e instanceof Error ? e.message : String(e)}`);
});
