import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  type AssistConfig,
  type AssistPreset,
  type CarSnapshot,
  type RawControls,
  type SetupParams,
  type TrackDef,
} from '../contracts';
import { CarSound, SOUND_CREDITS } from '../audio';
import {
  ACTION_NAMES,
  ACTIONS,
  assignKey,
  DEFAULT_BINDINGS,
  Input,
  PhotoPointer,
  Rumble,
  keyLabel,
  ownerOf,
  PAD_HELP,
  unbound,
  type Action,
  type MenuMove,
  type PhotoTap,
  type TapAction,
} from '../input';
import {
  coach,
  CoachSession,
  cornerGrades,
  curveAhead,
  RouteLine,
  sectorMarks,
  transitionsOf,
  withGoal,
  lanesOf,
  linkedCorners,
  listLessons,
} from '../modes';
import { CAR_ASSET, GameView, SURFACE_CREDITS } from '../render';
import { CAR, cgHeight, DT, SETUP_PRESETS } from '../sim';
import {
  Cursor,
  describeSetup,
  Hud,
  isTouch,
  padNavigate,
  renderMenu,
  TouchPad,
  type HudExtra,
  type MenuActions,
  type MenuState,
  type Place,
  type Tab,
} from '../ui';
import '../ui/style.css';
import '../ui/aftergrip.css';
import '../ui/aftergrip-hud.css';
import '../ui/aftergrip-replay.css';
import { FAROL, PATIO } from '../world';
import { AbTest, type AbPlace } from './ab';
import { BENCH_STEPS, Benchmark, benchResults, benchSummary, clearBench, FpsMeter } from './benchmark';
import { deliver, download, photoName, toPng } from './photo';
import { openComparison, readComparison, writeComparison } from './ab-store';
import { Replay, tapeOf, type Tape } from './replay';
import { Showroom } from './showroom';
import { Session } from './session';
import { exportSetup, GARAGE_LIMIT, importSetup, load, ProfileStore, type SaveResult } from './storage';

const MAX_FRAME = 0.1;
/** Menos que isto não é uma tentativa: o treinador e o replay ficam com a anterior (quadros). */
const SHORT_ATTEMPT = 120;
const TRACKS: Record<string, TrackDef> = { [PATIO.id]: PATIO, [FAROL.id]: FAROL };
const CAMERAS = { perseguicao: 'atrás', capo: 'no capô', aerea: 'do alto' } as const;

const query = new URLSearchParams(location.search);
const benchStep = query.has('bench') ? Number(query.get('bench')) : null;
const benchDone = benchStep !== null && benchStep >= BENCH_STEPS.length;
const menuRoot = document.getElementById('menu')!;
const touch = isTouch();
const saved = load(touch, matchMedia('(prefers-reduced-motion: reduce)').matches);
document.body.classList.toggle('touch', touch);
/** Janela pequena usa o painel do celular, mesmo com teclado. */
const compact = (): void =>
  void document.body.classList.toggle('compact', touch || innerWidth < 860 || innerHeight < 480);
compact();
window.addEventListener('resize', compact);
menuRoot.textContent = '';

const lessons = listLessons(PATIO, FAROL);
const cursor = new Cursor();
const ab = new AbTest();
const menu: MenuState = {
  screen: 'carregando',
  tab: 'ajustes',
  message: 'Carregando a pista…',
  notice: null,
  draft: { ...saved.setup },
  applied: saved.setup,
  previous: saved.previous,
  level: saved.level,
  focus: null,
  part: [],
  presets: SETUP_PRESETS,
  garage: saved.garage,
  place: { ...saved.place, area: TRACKS[saved.place.area] ? saved.place.area : PATIO.id, lesson: 0 },
  areas: [
    { id: PATIO.id, name: PATIO.name, note: 'Espaço aberto, com círculo e cones. O melhor para aprender.' },
    { id: FAROL.id, name: FAROL.name, note: 'Circuito de rua com 8 curvas, muros e prédios.' },
  ],
  lessons: [],
  lesson: null,
  score: null,
  coach: null,
  replay: null,
  photo: null,
  ab: ab.view({ track: PATIO, weather: 'seco', setup: saved.setup, assists: saved.assists }),
  preset: matchPreset(),
  assists: saved.assists,
  options: saved.options,
  keys: [],
  capture: null,
  unbound: [],
  padHelp: PAD_HELP,
  run: { maxAngle: 0, bandSeconds: 0, throttleCut: null },
  credit: `${CAR_ASSET.credit} ${SOUND_CREDITS} ${SURFACE_CREDITS}`,
  activeBackend: saved.options.backend,
  touch,
  canBenchmark: window.self === window.top,
};
/** O ajuste do jogador, guardado enquanto a Escola usa o carro da lição. */
let own: { applied: SetupParams; previous: SetupParams | null } | null = null;

function matchPreset(): AssistPreset | null {
  const same = (p: AssistPreset): boolean =>
    (Object.keys(ASSIST_PRESETS[p]) as (keyof AssistConfig)[]).every(
      (k) => ASSIST_PRESETS[p][k] === saved.assists[k],
    );
  return (Object.keys(ASSIST_PRESETS) as AssistPreset[]).find(same) ?? null;
}
const profile = new ProfileStore(saved);
function persist(): Promise<SaveResult> {
  const { place } = menu;
  Object.assign(saved, {
    setup: own?.applied ?? menu.applied,
    previous: own ? own.previous : menu.previous,
    assists: menu.assists,
    options: menu.options,
    garage: menu.garage,
    level: menu.level,
  });
  if (place.mode !== 'escola') saved.place = { mode: place.mode, area: place.area, weather: place.weather };
  return profile.save(saved);
}

/** Uma resposta atrasada não deve substituir o aviso de uma ação mais recente. */
async function saveGarage(success: string, prefix = ''): Promise<void> {
  const pending = { bad: false, text: 'Guardando…' };
  menu.notice = pending;
  paint();
  const previous = saved.garage;
  const attempted = menu.garage;
  const result = await persist();
  // A lista mostra só o que foi guardado. O rascunho continua disponível para exportação.
  if (menu.garage === attempted && result !== 'saved') {
    if (result === 'failed') saved.garage = previous;
    menu.garage = saved.garage;
    if (menu.notice !== pending) paint();
  }
  if (menu.notice !== pending) return;
  const why =
    result === 'conflict'
      ? 'A garagem mudou em outra aba. A versão salva foi mantida.'
      : 'O navegador não conseguiu guardar os dados.';
  menu.notice =
    result === 'saved'
      ? { bad: false, text: success }
      : {
          bad: true,
          text:
            prefix +
            why +
            (attempted.length < previous.length ? '' : ' Use Exportar para não perder o ajuste.'),
        };
  paint();
}
let actions: MenuActions;
let refresh = (): void => {};
const paint = (): void => {
  refresh();
  renderMenu(menuRoot, menu, actions, cursor);
};
const errors: string[] = [];
function fail(message: string): void {
  errors.push(message);
  Object.assign(menu, { screen: 'erro', message });
  paint();
}
/** Dá tempo de a tela de espera aparecer antes do trabalho pesado. */
const nextPaint = (): Promise<void> =>
  new Promise((done) => {
    const id = setTimeout(done, 250);
    requestAnimationFrame(() => {
      clearTimeout(id);
      setTimeout(done, 0);
    });
  });

async function boot(): Promise<void> {
  const bench =
    benchStep !== null && !benchDone ? new Benchmark(benchStep, Number(query.get('escala') ?? 1)) : null;
  const [backend, quality] = bench ? BENCH_STEPS[benchStep!] : [menu.options.backend, menu.options.quality];
  const circuit = bench ? BENCH_STEPS[benchStep!][2] : undefined;
  if (benchStep !== null)
    menu.place = {
      mode: 'livre',
      area: circuit ? FAROL.id : PATIO.id,
      weather: circuit ?? 'seco',
      lesson: 0,
    };
  const benchRoute = circuit ? new RouteLine(FAROL.route!) : null;
  const setup = (): SetupParams => (bench ? BASE_SETUP : menu.applied);
  const assists = (): AssistConfig => (bench ? ASSIST_PRESETS.iniciante : menu.assists);
  const w = Number(query.get('w'));
  const h = Number(query.get('h'));

  await RAPIER.init();
  let comparisonDb: IDBDatabase | undefined;
  const unavailable =
    'Não foi possível acessar a comparação salva. As passadas desta sessão podem se perder ao recarregar.';
  if (!bench) {
    try {
      comparisonDb = await openComparison();
      const previous = await readComparison(comparisonDb);
      if (previous) ab.restore(previous, TRACKS);
    } catch {
      ab.warning = unavailable;
    }
  }
  function saveComparison(): void {
    if (!comparisonDb) return;
    ab.warning = '';
    void writeComparison(comparisonDb, ab.snapshot()).catch(() => {
      ab.warning = unavailable;
      paint();
    });
  }
  const createSession = (place: Place): Session =>
    new Session(
      RAPIER,
      place,
      TRACKS[place.area],
      {
        setup,
        assists,
        touch,
        onRun(run) {
          const said = ab.add(run, here(), saveComparison);
          if (said) hud.toast(said, 5);
          extra.ab = ab.hint(here());
        },
        onTransition(count) {
          hud.toast(count > 1 ? `✓ Troca de lado: ${count} seguidas` : '✓ Troca de lado controlada', 2);
        },
        onPractice() {
          placeCar();
          pad?.show(true);
          // A lição 8 começa pelas perguntas, na tela dela
          if (session.school?.quiz?.question) open('modos');
          else hud.toast('Agora é a sua vez.', 3);
        },
      },
      bestOf(place),
    );
  const bestKey = (p: Place): string => `${p.area}|${p.weather}|${menu.preset ?? 'proprio'}`;
  const bestOf = (p: Place): number => saved.best[bestKey(p)] ?? 0;

  let session = createSession(menu.place);
  const view = await GameView.create({
    canvas: document.getElementById('view') as HTMLCanvasElement,
    quality,
    backend,
    track: session.track,
    weather: menu.place.weather,
    dims: {
      wheelbase: CAR.wheelbase,
      track: CAR.track,
      wheelRadius: CAR.wheelRadius,
      cgHeight: CAR.cgHeight,
    },
    frontWeight: BASE_SETUP.frontWeight,
    keepLast: !touch,
    touch,
    // O medidor compara as qualidades como elas vêm de fábrica
    smoke: bench ? 'auto' : menu.options.smoke,
    shadow: bench ? 'auto' : menu.options.shadow,
    sharpness: bench ? 'auto' : menu.options.sharpness,
    ...(w > 0 && h > 0 ? { size: [w, h] as [number, number] } : {}),
  });
  const showroom = new Showroom(view);
  const sound = new CarSound();
  // Sem som o jogo continua: só avisa
  const soundReady = sound.prepare().then(
    () => true,
    (e: unknown) => {
      console.warn('som', e);
      return false;
    },
  );
  sound.setWeather(menu.place.weather);
  const hud = new Hud(document.getElementById('hud')!, () => actions.drive('pratica'));
  const meter = new FpsMeter();
  const extra: HudExtra = { ab: '', abAt: -1 };
  const coaching = new CoachSession();
  /** Última tentativa que valeu, para o replay. */
  let attempt: Tape | null = null;
  let analysed = 0;
  let replay: Replay | null = null;
  let running = false;
  let busy = false;
  let muted = false;
  let acc = 0;
  let started = false;
  /** Lição já comemorada, e quanto falta para abrir a tela dela (s). */
  let celebrated = false;
  let finishIn = 0;
  menu.activeBackend = view.backend;

  const input = new Input(onTap, onMove);
  const rumble = new Rumble(() => input.pad);
  const pad = touch
    ? new TouchPad(document.getElementById('touch')!, { hold: (a) => input.hold(a), tap: onTap })
    : null;
  const here = (): AbPlace => ({
    track: session.track,
    weather: session.place.weather,
    setup: setup(),
    assists: assists(),
    lesson: session.place.mode === 'escola',
  });

  refresh = () => {
    menu.lessons = lessons.map((def) => ({ def, done: saved.school.includes(def.number) }));
    const { school, challenge } = session;
    const quiz = school?.quiz;
    menu.lesson = school
      ? {
          view: school.view.lesson,
          hasDemo: hasDemo(),
          quiz: quiz?.question
            ? {
                index: quiz.index,
                total: quiz.total,
                text: quiz.question.text,
                options: quiz.question.options,
              }
            : null,
          started,
        }
      : null;
    menu.score =
      challenge && challenge.view.mode === 'desafio'
        ? {
            total: challenge.view.score.total,
            best: challenge.view.score.best,
            lastLap: challenge.keeper.lastLap,
            grade: challenge.keeper.grade,
          }
        : null;
    menu.run = session.run;
    menu.ab = ab.view(here());
    menu.unbound = unbound(saved.bindings).map((a) => ACTION_NAMES[a]);
    menu.keys = ACTIONS.map((id) => ({
      id,
      name: ACTION_NAMES[id],
      keys: saved.bindings[id].map((c) => ({ label: keyLabel(c), fixed: c === 'Escape' })),
    }));
    if (menu.replay && replay) {
      menu.replay.playing = replay.playing;
      menu.replay.camera = CAMERAS[view.camera.mode];
    }
  };
  /** A lição tem demonstração? Guardado ao abrir, porque ela some na prática. */
  let demoKnown = false;
  const hasDemo = (): boolean => demoKnown;

  /** As faixas que contam para a lição 7 e para os pontos ficam pintadas na pista. */
  function paintLanes(): void {
    const { track, place } = session;
    const route = track.route ? new RouteLine(track.route) : null;
    view.camera.ahead = route && ((x, z, heading, speed) => curveAhead(route, x, z, heading, speed));
    const lesson = place.mode === 'escola' && place.lesson === 7;
    const only = lesson ? linkedCorners(track)?.corners : undefined;
    view.paintLanes(
      lesson || place.mode === 'desafio' ? lanesOf(track, only) : [],
      only ? sectorMarks(track, only[0]) : [],
    );
  }
  const fitCar = (p: SetupParams): void => view.fit(p.frontWeight, cgHeight(p));
  /** O carro voltou à largada, ou voltou do replay: câmera, rodas e resumo no lugar. */
  function placeCar(): void {
    acc = 0;
    analysed = 0;
    fitCar(session.setup);
    view.teleported(session.cur.heading);
    hud.setup(describeSetup(session.setup), session.setup.turbo > 0);
    extra.ab = ab.hint(here());
  }
  function restart(): void {
    review();
    keepBest();
    session.restart();
    placeCar();
  }
  /** Fim de uma tentativa: guarda a gravação e pede a explicação ao treinador. */
  function review(): void {
    const fresh = session.driven - analysed;
    if (session.showing || fresh < SHORT_ATTEMPT) return;
    const { recorder } = session;
    const used = { ...session.setup };
    attempt = { log: recorder.copy(), setup: used };
    const last = recorder.copy(recorder.length - fresh);
    menu.coach = withGoal(coaching.add(coach(last, used), used), last);
    analysed = session.driven;
  }
  function keepBest(): void {
    const { challenge } = session;
    if (challenge?.view.mode !== 'desafio') return;
    const { best } = challenge.view.score;
    if (best <= bestOf(session.place)) return;
    saved.best[bestKey(session.place)] = Math.floor(best);
    persist();
  }
  function forget(): void {
    coaching.reset();
    menu.coach = null;
    attempt = null;
  }

  function applyOptions(): void {
    const o = menu.options;
    view.camera.calm = o.calm;
    if (!bench) {
      view.setSmoke(o.smoke);
      view.setSharpness(o.sharpness);
    }
    view.camera.anticipate = o.lookAhead;
    view.lean(o.lean);
    view.camera.impact = o.impact;
    hud.scale(o.hudScale);
    hud.profile(o.hudProfile);
    hud.inputPanel(o.inputPanel);
    hud.fps('');
    meter.clear();
    hud.steady(o.steady);
    sound.setVolume(muted ? 0 : o.volume);
    input.deadzone = o.deadzone;
    rumble.strength = o.rumble;
  }
  function applyKeys(): void {
    input.setBindings(saved.bindings);
    showKeys();
  }
  /** Dicas do painel e do menu, conforme o que a pessoa está usando. */
  function showKeys(): void {
    document.body.classList.toggle('pad-nav', input.source === 'gamepad');
    const k = (a: Action): string => (saved.bindings[a][0] ? keyLabel(saved.bindings[a][0]) : '?');
    hud.keys(
      input.source === 'gamepad'
        ? 'Direcional ▲ ajustes · Y ou △ câmera · ◀ foto · Menu ou Options pausa'
        : `${k('lab')} ajustes · ${k('camera')} câmera · ${k('photo')} foto · ${k('reset')} largada · ${k('pause')} pausa`,
      input.source === 'gamepad' ? 'LB/L1' : touch ? 'Toque' : k('clutch'),
    );
  }

  function drive(): void {
    if (session.school?.quiz?.question) {
      open('modos');
      return;
    }
    closeReplay();
    menu.screen = 'nenhuma';
    menu.notice = null;
    started = true;
    running = input.driving = true;
    input.release();
    hud.show(true);
    pad?.show(true, !session.showing);
    (document.activeElement as HTMLElement | null)?.blur();
    paint();
  }
  function open(tab: Tab): void {
    if (running) {
      review();
      keepBest();
      menu.draft = { ...menu.applied };
    }
    running = input.driving = false;
    input.release();
    hud.show(false);
    pad?.show(false);
    show(tab);
    // Quem usa só o teclado continua da aba aberta
    menuRoot.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true });
  }
  function show(tab: Tab): void {
    if (tab !== menu.tab) {
      menu.notice = null;
      menu.focus = null;
      menu.part = [];
      cancelCapture();
    }
    menu.screen = 'menu';
    menu.tab = tab;
    if (tab !== 'replay') closeReplay();
    else if (!replay && attempt) openReplay(attempt, null);
    paint();
  }

  function openReplay(main: Tape, other: Tape | null): void {
    closeReplay();
    replay = new Replay(main, other, session.track);
    const time = menu.coach ? menu.coach.time - replay.start : -1;
    menu.replay = {
      source: other ? 'comparacao' : 'ultima',
      title: other
        ? 'Carro laranja: última passada de B. Fantasma: última passada de A.'
        : `Últimos ${Math.round(replay.seconds)} s gravados, com ${describeSetup(main.setup)}.`,
      seconds: replay.seconds,
      playing: false,
      camera: CAMERAS[view.camera.mode],
      series: replay.series,
      mark: !other && time >= 0 && time <= replay.seconds ? time : null,
      align: other ? replay.align : null,
      swaps: transitionsOf(main.log),
      corners: cornerGrades(main.log, session.track),
    };
    fitCar(main.setup);
    seek(0);
  }
  function closeReplay(): void {
    if (!replay) return;
    replay = null;
    menu.replay = null;
    view.hideGhost();
    fitCar(session.setup);
    view.teleported(session.cur.heading);
  }
  function seek(t: number): void {
    if (!replay) return;
    replay.seek(t);
    view.teleported(replay.a.heading);
    cursor.set(replay.time);
  }

  /** Congela a cena, dirigindo, no menu ou no instante do replay, e solta a câmera. */
  function openPhoto(): void {
    if (menu.photo || busy || !(menu.screen === 'menu' || menu.screen === 'nenhuma')) return;
    const driving = running;
    running = input.driving = false;
    replay?.play(false);
    hud.show(false);
    pad?.show(false);
    menu.screen = 'foto';
    // Um quadro com a câmera do jogo: quem vem dos Ajustes ainda está com a da garagem
    draw(0);
    view.startPhoto();
    input.flying = true;
    const zoom = view.photo!.zoom;
    menu.photo = {
      driving,
      hidden: false,
      busy: false,
      zoom,
      moved: false,
      shot: null,
      note: '',
      failed: false,
    };
    (document.activeElement as HTMLElement | null)?.blur();
    paint();
  }
  function closePhoto(): void {
    const p = menu.photo;
    if (!p) return;
    input.flying = false;
    shoot = null;
    view.endPhoto();
    if (p.shot) URL.revokeObjectURL(p.shot);
    menu.photo = null;
    if (p.driving) drive();
    else {
      menu.screen = 'menu';
      paint();
      menuRoot.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true });
    }
  }
  /** Foto pedida, à espera do próximo quadro. */
  let shoot: { done(image: HTMLCanvasElement): void; fail(e: unknown): void } | null = null;
  function takePhoto(): void {
    const { done, fail } = shoot!;
    shoot = null;
    try {
      done(view.capture(() => draw(0)));
    } catch (e) {
      fail(e);
    }
  }
  async function savePhoto(): Promise<void> {
    const p = menu.photo;
    if (!p || p.busy) return;
    p.busy = true;
    try {
      const image = await new Promise<HTMLCanvasElement>((done, fail) => (shoot = { done, fail }));
      paint();
      const png = await toPng(image);
      if (p.shot) URL.revokeObjectURL(p.shot);
      p.shot = URL.createObjectURL(png);
      const how = await deliver(photoName(new Date()), png, touch);
      const size = `${image.width} × ${image.height}`;
      p.failed = false;
      p.note = {
        baixou: `Foto de ${size} nos downloads. Se não aparecer lá, salve pela miniatura.`,
        enviou: `Foto de ${size} compartilhada.`,
        desistiu: 'Você fechou sem salvar. A miniatura ainda é a foto inteira.',
      }[how];
    } catch (e) {
      console.warn('foto', e);
      p.failed = true;
      // O aviso fica na barra
      p.hidden = false;
      p.note = 'A foto não saiu. Tente de novo; se repetir, baixe a qualidade em Opções.';
    }
    p.busy = false;
    // Saiu do modo enquanto a imagem era gerada
    if (menu.photo !== p && p.shot) URL.revokeObjectURL(p.shot);
    paint();
  }
  function onPhoto(a: PhotoTap): void {
    if (!menu.photo) return;
    if (a === 'exit') closePhoto();
    else if (a === 'save') void savePhoto();
    else {
      menu.photo.hidden = !menu.photo.hidden;
      paint();
    }
  }
  input.onPhoto = onPhoto;
  new PhotoPointer(menuRoot, {
    active: () => menu.photo !== null,
    drag: (dx, dy) => view.photo?.drag(dx, dy, innerHeight),
    slide: (dx, dy, spread) => view.photo?.slide(dx, dy, spread, innerHeight),
    wheel: (by) => zoomPhoto((menu.photo?.zoom ?? 1) * Math.pow(2, by / 4)),
    tap: () => menu.photo?.hidden && onPhoto('hide'),
  });
  function zoomPhoto(zoom: number): void {
    if (!view.photo || !menu.photo) return;
    view.photo.zoom = zoom;
    menu.photo.zoom = view.photo.zoom;
    paint();
  }

  /** Troca de área, clima, modo ou lição. Só refaz o que mudou. */
  async function travel(place: Place, tab: Tab): Promise<void> {
    if (busy) return;
    keepBest();
    closeReplay();
    busy = true;
    running = input.driving = false;
    // Tempo de cada etapa da troca, para saber onde a espera está (PJ-13)
    const steps: string[] = [];
    let mark = performance.now();
    const timed = (name: string): void => {
      steps.push(`${name} ${Math.round(performance.now() - mark)} ms`);
      mark = performance.now();
    };
    const old = session.place;
    const moved = old.area !== place.area || old.weather !== place.weather;
    Object.assign(menu, {
      screen: 'carregando',
      message: `Abrindo ${TRACKS[place.area].name}, ${place.weather === 'seco' ? 'seco ao entardecer' : 'molhado à noite'}…`,
    });
    if (moved) {
      paint();
      await nextPaint();
      timed('aviso');
    }
    if (place.mode === 'escola') {
      own ??= { applied: menu.applied, previous: menu.previous };
      lessonCar(place.lesson);
    } else if (own) {
      Object.assign(menu, own);
      own = null;
    }
    menu.draft = { ...menu.applied };
    menu.place = place;
    session.dispose();
    session = createSession(place);
    demoKnown = session.showing;
    started = celebrated = false;
    finishIn = 0;
    forget();
    if (moved) {
      timed('física');
      view.change(session.track, place.weather);
      timed('cena');
    }
    paintLanes();
    placeCar();
    if (moved) {
      sound.setWeather(place.weather);
      await view.warmUp(session.cur, session.sim.props);
      view.teleported(session.cur.heading);
      timed('materiais');
      console.info(`Troca para ${place.area}, ${place.weather}: ${steps.join(', ')}`);
    }
    persist();
    busy = false;
    last = performance.now();
    open(tab);
  }
  function lessonCar(n: number): void {
    menu.applied = { ...BASE_SETUP, ...lessons.find((l) => l.number === n)!.setup };
    menu.previous = null;
    menu.draft = { ...menu.applied };
  }
  const go = (place: Place, tab: Tab): void =>
    void travel(place, tab).catch((e: unknown) => {
      console.error(e);
      fail(`Não foi possível abrir a pista: ${e instanceof Error ? e.message : String(e)}`);
    });

  function change(next: SetupParams): void {
    menu.previous = menu.applied;
    menu.applied = next;
    menu.draft = { ...next };
    menu.coach = null;
    persist();
    closeReplay();
    session.clearSummary();
    session.restart();
    placeCar();
    drive();
    const step = ab.active ? ` ${ab.hint(here())}.` : '';
    hud.toast(`Ajuste aplicado: ${describeSetup(next)}.${step}`, ab.active ? 5 : 3);
  }
  function assistsChanged(): void {
    saved.assists = menu.assists;
    menu.preset = matchPreset();
    persist();
    // O resumo e o corte medidos eram das ajudas antigas
    session.clearSummary();
    const discarded = session.runs.checkAssists(menu.assists);
    extra.ab = ab.hint(here());
    if (discarded && ab.active && !session.school)
      hud.toast('As ajudas mudaram. Passada descartada. Volte às ajudas do lado A e faça outra passada.', 5);
    // Pontos e recorde são por nível de ajuda
    if (session.challenge) {
      session.renewMode(bestOf(session.place));
      session.restart();
      placeCar();
    }
    paint();
  }

  function onTap(a: TapAction): void {
    if (bench || busy || !(menu.screen === 'menu' || menu.screen === 'nenhuma')) return;
    if (a === 'pause' || a === 'lab') {
      if (running) open(a === 'lab' ? 'ajustes' : menu.tab);
      else drive();
    } else if (a === 'photo') openPhoto();
    else if (!running) return;
    else if (a === 'reset') {
      if (session.showing) session.school!.showDemo();
      restart();
    } else if (a === 'camera') {
      hud.toast(`Câmera ${CAMERAS[view.camera.next()]}`, 1.5);
      view.camera.snap(session.cur.heading);
    } else if (a === 'telemetry') hud.toggleDetails();
    else if (a === 'mute') {
      muted = !muted;
      applyOptions();
      hud.toast(muted ? 'Som desligado' : 'Som ligado', 1.5);
    }
  }

  /** Controle com o menu aberto, ou na tela inicial. */
  function onMove(m: MenuMove): void {
    if (bench || busy || !['menu', 'inicio', 'medicao'].includes(menu.screen)) return;
    document.body.classList.add('pad-nav');
    if (padNavigate(menuRoot, m) || menu.screen !== 'menu') return;
    if (m === 'back') {
      if (menu.capture) actions.swapKey(false);
      else actions.resume();
      return;
    }
    const tabs = [...menuRoot.querySelectorAll<HTMLElement>('[role=tab]')];
    const at = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const next = tabs[(at + (m === 'next' ? 1 : -1) + tabs.length) % tabs.length];
    next.click();
    next.focus();
  }
  /** Botão de controle pode não liberar o som no navegador: avisa e tenta de novo no próximo toque. */
  function checkSound(): void {
    if (input.source === 'gamepad')
      setTimeout(
        () => sound.waiting && hud.toast('O som espera um clique ou uma tecla: regra do navegador.', 6),
        7000,
      );
  }
  for (const e of ['pointerdown', 'keydown'] as const)
    window.addEventListener(e, () => {
      document.body.classList.remove('pad-nav');
      if (sound.waiting) sound.start();
    });

  function cancelCapture(): void {
    menu.capture = null;
    input.capture(null);
  }
  function listen(action: Action, slot: number, message: string): void {
    menu.capture = { action, slot, conflict: null, message };
    input.capture((code) => {
      if (code === null) menu.capture = null;
      else if (code === '') {
        listen(action, slot, 'Essa tecla é do navegador ou do sistema. Aperte outra. Esc desiste.');
        return;
      } else {
        const owner = ownerOf(saved.bindings, code, action);
        if (owner)
          menu.capture = {
            action,
            slot,
            message: '',
            conflict: { code, key: keyLabel(code), owner: ACTION_NAMES[owner] },
          };
        else bind(action, slot, code);
      }
      paint();
    });
    paint();
  }
  function bind(action: Action, slot: number, code: string): void {
    saved.bindings = assignKey(saved.bindings, action, slot, code);
    menu.capture = null;
    persist();
    applyKeys();
  }

  actions = {
    start() {
      void persist().then((result) => {
        if (result === 'failed' && running)
          hud.toast('Este navegador não deixa guardar dados. Seus ajustes somem ao fechar.', 6);
      });
      sound.start();
      drive();
      const k = (a: Action): string => keyLabel(saved.bindings[a][0] ?? '?');
      hud.toast(
        !hasSound
          ? 'O som não carregou. O jogo segue mudo.'
          : touch
            ? 'Segure Acelerar; ◀ e ▶ viram'
            : input.source === 'gamepad'
              ? 'RT ou R2 acelera, o analógico vira, A ou ✕ é o freio de mão'
              : `${k('throttle')} acelera, ${k('left')} e ${k('right')} viram, ${k('handbrake')} é o freio de mão`,
        6,
      );
      checkSound();
    },
    startSchool() {
      persist();
      sound.start();
      actions.openLesson((lessons.find((l) => !saved.school.includes(l.number)) ?? lessons[0]).number);
    },
    resume() {
      sound.start();
      drive();
    },
    tab: show,
    go(p) {
      const base = menu.place.mode === 'escola' ? { ...saved.place, lesson: 0 } : menu.place;
      const next: Place = { ...base, area: TRACKS[base.area] ? base.area : PATIO.id, ...p, lesson: 0 };
      if (JSON.stringify(next) !== JSON.stringify(menu.place)) go(next, 'modos');
    },
    openLesson(n) {
      const def = lessons.find((l) => l.number === n)!;
      go({ mode: 'escola', area: def.trackId, weather: def.weather, lesson: n }, 'modos');
    },
    drive(what) {
      const { school } = session;
      if (!school) return;
      if (what === 'demo') school.showDemo();
      else school.practice();
      lessonCar(session.place.lesson);
      menu.coach = null;
      celebrated = false;
      finishIn = 0;
      session.restart();
      placeCar();
      drive();
    },
    answer(option) {
      session.school?.answer(option);
      started = true;
      paint();
      // Acabaram as perguntas: o foco vai para o botão de praticar
      if (!session.school?.quiz?.question) menuRoot.querySelector<HTMLElement>('.lesson .primary')?.focus();
    },
    level(l) {
      Object.assign(menu, { level: l, notice: null, focus: null, part: [] });
      persist();
      paint();
    },
    openParam(id) {
      show('ajustes');
      menu.level = 'avancado';
      menu.focus = id;
      paint();
    },
    look(ids) {
      if (ids.join() === menu.part.join()) return;
      menu.part = ids;
      showroom.wake();
      // A tela pede isto de um efeito, que pode rodar no meio de outro redesenho: um dentro do outro trava o menu
      queueMicrotask(paint);
    },
    turn: (deg) => showroom.turn(deg, 0),
    draft(p) {
      showroom.wake();
      menu.draft = { ...menu.draft, ...p };
      menu.notice = null;
      paint();
    },
    apply: () => change({ ...menu.draft }),
    swapPrevious: () => menu.previous && change(menu.previous),
    restoreBase() {
      menu.draft = { ...BASE_SETUP };
      paint();
    },
    undo() {
      menu.draft = { ...menu.applied };
      paint();
    },
    saveSetup(name) {
      const clean = name.trim().slice(0, 60);
      const list = menu.garage.filter((d) => d.name !== clean);
      if (list.length >= GARAGE_LIMIT) {
        menu.notice = { bad: true, text: `Cabem ${GARAGE_LIMIT} ajustes. Apague um para guardar outro.` };
        paint();
        return;
      }
      const replaced = list.length < menu.garage.length;
      menu.garage = [...list, { schema: 3, name: clean, params: { ...menu.draft } }];
      void saveGarage(`“${clean}” ${replaced ? 'atualizado' : 'guardado'}.`);
    },
    removeSetup(index) {
      menu.garage = menu.garage.filter((_, i) => i !== index);
      void saveGarage('Ajuste apagado.');
    },
    exportText(index) {
      const d = index === null ? null : menu.garage[index];
      return exportSetup(d?.name ?? 'Meu ajuste', d?.params ?? menu.draft);
    },
    importText(text) {
      const r = importSetup(text);
      if (!r.ok) menu.notice = { bad: true, text: r.message };
      else {
        const { doc, clamped } = r;
        let name = doc.name;
        for (let n = 2; menu.garage.some((d) => d.name === name); n++)
          name = `${doc.name.slice(0, 54)} (${n})`;
        const fits = menu.garage.length < GARAGE_LIMIT;
        if (fits) menu.garage = [...menu.garage, { ...doc, name }];
        menu.draft = { ...doc.params };
        const label = `“${name}” importado`;
        const limits = clamped ? ` ${clamped} valores estavam fora da faixa e foram para o limite.` : '';
        if (fits) {
          void saveGarage(
            `${label} e guardado. Toque em Aplicar para usar.${limits}`,
            `${label}, mas não guardado.${limits} `,
          );
          return;
        }
        menu.notice = {
          bad: true,
          text: `${label}, mas não guardado: a lista está cheia. Toque em Aplicar para usar.${limits}`,
        };
      }
      paint();
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Dentro de outra página a área de transferência pode estar bloqueada; o texto já está selecionado
        return document.execCommand('copy');
      }
    },
    download(name, text) {
      const file = `${name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json`;
      download(file, new Blob([text], { type: 'application/json' }));
    },

    seek,
    play(on) {
      sound.start();
      replay?.play(on);
      paint();
    },
    replayCamera() {
      view.camera.next();
      if (replay) view.cut(replay.a.heading);
      paint();
    },
    align(a) {
      if (!replay || !menu.replay) return;
      replay.align = menu.replay.align = a;
      seek(replay.time);
      paint();
    },
    explain() {
      if (menu.tab !== 'replay' || menu.replay?.source !== 'ultima') {
        closeReplay();
        show('replay');
      }
      replay?.play(false);
      if (menu.replay?.mark != null) seek(menu.replay.mark);
      paint();
    },
    replayLast() {
      closeReplay();
      show('replay');
    },

    openPhoto,
    photo: onPhoto,
    photoZoom: zoomPhoto,

    abStart() {
      const begin = (): void => {
        ab.start(here());
        saveComparison();
        session.restart();
        placeCar();
        drive();
        hud.toast('Lado A: faça 3 passadas com o ajuste de agora.', 5);
      };
      if (menu.place.mode !== 'escola') begin();
      else {
        const next: Place = { ...saved.place, mode: 'livre', lesson: 0 };
        if (!TRACKS[next.area]) next.area = PATIO.id;
        void travel(next, 'comparar').then(begin, (e: unknown) => fail(String(e)));
      }
    },
    abReset() {
      ab.reset();
      saveComparison();
      extra.ab = '';
      paint();
    },
    abGhost() {
      const { pair } = ab;
      if (!pair || ab.view(here()).blocked) return;
      openReplay(tapeOf(pair.main), tapeOf(pair.ghost));
      show('replay');
    },

    preset(p) {
      menu.assists = { ...ASSIST_PRESETS[p] };
      assistsChanged();
    },
    assist(id, on) {
      menu.assists = { ...menu.assists, [id]: on };
      assistsChanged();
    },
    option(o) {
      menu.options = { ...menu.options, ...o };
      persist();
      applyOptions();
      if (o.rumble !== undefined) rumble.sample();
      paint();
    },
    captureKey: (a, slot) => listen(a, slot, ''),
    swapKey(yes) {
      const c = menu.capture;
      if (yes && c?.conflict) bind(c.action, c.slot, c.conflict.code);
      cancelCapture();
      paint();
    },
    resetKeys() {
      saved.bindings = { ...DEFAULT_BINDINGS };
      cancelCapture();
      persist();
      applyKeys();
      paint();
    },
    pad: () =>
      input.padName
        ? {
            name: input.padName,
            steer: session.raw.steer,
            throttle: session.raw.throttle,
            brake: session.raw.brake,
            shakes: rumble.available,
          }
        : null,

    reload: () => location.reload(),
    benchmark() {
      clearBench();
      location.search = '?bench=0';
    },
    copyBench: () => void actions.copy(JSON.stringify(benchResults(), null, 1)),
    leaveBenchmark: () => (location.search = ''),
  };

  function tick(): void {
    if (bench && benchRoute) bench.follow(session.raw, session.cur, benchRoute);
    else if (bench) bench.drive(session.raw, session.cur);
    session.tick();
    view.mark(session.cur);
  }
  function watchLesson(dt: number): void {
    const { school } = session;
    if (!school || celebrated) return;
    if (finishIn > 0) {
      finishIn -= dt;
      if (finishIn <= 0) {
        celebrated = true;
        open('modos');
      }
    } else if (school.view.lesson.phase === 'concluida') {
      finishIn = 1.6;
      if (!saved.school.includes(school.number)) saved.school = [...saved.school, school.number];
      persist();
      hud.toast('✓ Lição concluída!', 2);
    }
  }

  // Arrastar no espaço ao lado do painel gira o carro
  let grab: { id: number; x: number; y: number } | null = null;
  menuRoot.addEventListener('pointerdown', (e) => {
    if (e.target !== menuRoot || !showroom.active || grab) return;
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
    menuRoot.setPointerCapture(e.pointerId);
  });
  menuRoot.addEventListener('pointermove', (e) => {
    if (grab?.id !== e.pointerId) return;
    showroom.turn((grab.x - e.clientX) * 0.4, (e.clientY - grab.y) * 0.3);
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  for (const e of ['pointerup', 'pointercancel'] as const)
    menuRoot.addEventListener(e, (up) => grab?.id === up.pointerId && (grab = null));

  let last = performance.now();
  let idle = 0;
  let shownSource = input.source;
  let failed = false;
  function frame(now: number): void {
    if (failed) return;
    requestAnimationFrame(frame);
    const real = now - last;
    last = now;
    if (busy) return;
    const begin = performance.now();
    const dt = Math.min(MAX_FRAME, real / 1000);
    if (!bench) input.poll(session.raw);
    if (input.source !== shownSource) {
      shownSource = input.source;
      showKeys();
    }
    if (running) {
      acc += dt;
      while (running && acc >= DT) {
        acc -= DT;
        tick();
        if (!bench) input.consumeShift(session.raw);
      }
      if (session.flipped > 1.5)
        hud.toast(
          `O carro capotou. ${touch ? 'Toque em Largada para recomeçar' : 'Volte à largada para recomeçar'}.`,
        );
    } else if (replay?.playing) {
      if (!replay.advance(dt)) paint();
      cursor.set(replay.time);
    }
    const flew = view.fly(input.fly, dt);
    // Voltou a enquadrar: a barra encolhe
    if (flew && menu.photo && (!menu.photo.moved || menu.photo.note)) {
      menu.photo.moved = true;
      menu.photo.note = '';
      paint();
    }
    if (menu.photo && view.photo && Math.abs(view.photo.zoom - menu.photo.zoom) > 0.005)
      zoomPhoto(view.photo.zoom);
    // Com o menu aberto o carro está parado: dez quadros por segundo bastam e a placa descansa
    idle = running || (replay && !menu.photo) || showroom.busy || flew ? 0 : idle + real;
    if (shoot) takePhoto();
    else if (bench?.wantsGpu) view.measureGpu(() => draw(dt), bench.gpuTime);
    else if (idle === 0 || idle > 100) {
      draw(dt);
      idle = 0;
    }
    if (running) {
      extra.abAt = ab.active && session.runs.event !== 'fora' ? (session.runs.section?.position ?? -1) : -1;
      if (menu.options.showFps && !bench) {
        const text = meter.frame(real);
        if (text) hud.fps(text);
      }
      hud.update(session.cur, session.active, session.driver.report, dt, session.mode.view, extra);
      watchLesson(dt);
    }
    if (replay) sound.update(replay.b, replay.playing);
    else sound.update(session.cur, running);
    const mine = running && !bench && !session.showing && input.source === 'gamepad';
    rumble.update(session.cur, session.driver.report.brakeCut, mine, now);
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
  function draw(dt: number): void {
    const { props } = session.sim;
    const o = menu.options;
    const show = menu.screen === 'menu' && menu.tab === 'ajustes' && o.showCar && !replay;
    if (show !== showroom.active) {
      if (show) showroom.open();
      else {
        showroom.close();
        fitCar(replay ? replay.main.setup : session.setup);
        view.teleported((replay?.a ?? session.cur).heading);
      }
    }
    if (show) {
      showroom.draw(
        { track: session.track, setup: menu.draft, focus: menu.part, props, calm: o.calm || o.still },
        dt,
      );
      return;
    }
    // Na comparação os dois carros precisam ficar nítidos
    view.motionBlur = replay !== null && !replay.other && o.motionBlur && !o.calm;
    if (replay) {
      if (replay.ghost) view.showGhost(replay.ghost, replay.other!.setup.frontWeight);
      view.draw(replay.a, replay.b, replay.k, replay.props ?? props, 0, false, replay.playing ? dt : 0);
    } else
      view.draw(session.prev, session.cur, acc / DT, props, input.look, input.lookBack, running ? dt : 0);
  }

  paintLanes();
  placeCar();
  applyOptions();
  applyKeys();
  await view.warmUp(session.cur, session.sim.props);
  view.teleported(session.cur.heading);
  const hasSound = await soundReady;
  const leave = (): void => {
    if (running && !bench && !query.has('sempausa')) open(menu.tab);
  };
  window.addEventListener('blur', leave);
  window.addEventListener('gamepaddisconnected', () => input.source === 'gamepad' && leave());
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
  // Leitura e direção para os testes de ponta a ponta
  Object.assign(globalThis, {
    __jogo: {
      estado: () => session.cur,
      erros: errors,
      problemas: view.problems,
      ajuste: () => menu.applied,
      estatisticas: () => view.stats,
      memoria: () => view.memory,
      lugar: () => session.place,
      garagem: () => showroom.active,
      modo: () => session.mode.view,
      comparacao: () => ab.view(here()),
      replay: () =>
        replay ? { time: replay.time, ghost: replay.ghost !== null, playing: replay.playing } : null,
      som: () => sound.bank,
      foto: () => {
        const c = view.camera.camera;
        return menu.photo && { at: c.position.toArray(), zoom: view.photo!.zoom };
      },
      /** Dirige `seconds` da simulação de uma vez, com os comandos de `pilot`, pelo mesmo caminho do laço. */
      avancar(seconds: number, pilot: (car: CarSnapshot, raw: RawControls) => void) {
        for (let i = 0; i < seconds / DT && running; i++) {
          pilot(session.cur, session.raw);
          tick();
        }
      },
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
