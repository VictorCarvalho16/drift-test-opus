import type RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  BASE_SETUP,
  createSnapshot,
  neutralControls,
  radToDeg,
  type AssistConfig,
  type CarSnapshot,
  type GameMode,
  type RawControls,
  type Run,
  type SetupParams,
  type TelemetryFrame,
  type TrackDef,
  type Weather,
} from '../contracts';
import {
  ChallengeMode,
  createFrame,
  createMode,
  DEMO_ASSISTS,
  Recorder,
  RunTracker,
  SchoolMode,
  TransitionMeter,
} from '../modes';
import { DriverAssist, DT, Simulation } from '../sim';
import type { Place, RunSummary } from '../ui';

const STEPS_PER_FRAME = 4;

export interface SessionPort {
  /** Ajuste e ajudas do jogador, lidos a cada passo. */
  setup(): SetupParams;
  assists(): AssistConfig;
  touch: boolean;
  /** Uma passada pelo trecho medido terminou. */
  onRun(run: Run): void;
  /** A demonstração acabou e o carro voltou à largada da lição. */
  onPractice(): void;
  /** No Treino Livre, uma troca de lado controlada acabou de ser reconhecida. */
  onTransition(count: number): void;
}

/** Uma área, um clima e um modo em andamento: física, ajudas, telemetria e regras. Não conhece a tela. */
export class Session {
  prev: CarSnapshot = createSnapshot();
  cur: CarSnapshot = createSnapshot();
  /** Pedido do jogador. A entrada escreve aqui. */
  readonly raw: RawControls = neutralControls();
  readonly driver = new DriverAssist();
  readonly recorder = new Recorder();
  private readonly transitions = new TransitionMeter();
  readonly run: RunSummary = { maxAngle: 0, bandSeconds: 0, throttleCut: null };
  sim: Simulation;
  runs: RunTracker;
  mode: GameMode;
  /** Há quanto tempo o carro está deitado (s). */
  flipped = 0;
  /** Quadros dirigidos pelo jogador desde a última largada. */
  driven = 0;
  private readonly demoRaw: RawControls = neutralControls();
  private readonly frame: TelemetryFrame = createFrame();
  private demoSetup: SetupParams = BASE_SETUP;
  private sub = 0;
  private cutSum = 0;
  private cutTime = 0;

  constructor(
    rapier: typeof RAPIER,
    readonly place: Place,
    readonly track: TrackDef,
    private readonly port: SessionPort,
    best = 0,
  ) {
    this.frame.assist = this.driver.report;
    this.mode = this.createMode(best);
    this.runs = new RunTracker(track, this.context);
    this.sim = new Simulation(rapier, track, this.setup, this.spawn, 0, 1, place.weather);
    this.restart();
  }

  private readonly context = (): { setup: SetupParams; assists: AssistConfig; weather: Weather } => ({
    setup: this.port.setup(),
    assists: this.port.assists(),
    weather: this.place.weather,
  });
  private createMode(best: number): GameMode {
    const { place, track, port } = this;
    const o = { track, context: this.context, touch: port.touch, best };
    // A ordem dos pedidos muda a cada vez que a lição abre
    if (place.mode === 'escola')
      return createMode('escola', { ...o, lesson: place.lesson, seed: 1 + (Date.now() % 9973) });
    return place.mode === 'desafio' ? createMode('desafio', o) : createMode('livre', o);
  }
  /** Outras ajudas ou outro recorde: as regras recomeçam no mesmo lugar. */
  renewMode(best: number): void {
    this.mode = this.createMode(best);
  }

  get school(): SchoolMode | null {
    return this.mode instanceof SchoolMode ? this.mode : null;
  }
  get challenge(): ChallengeMode | null {
    return this.mode instanceof ChallengeMode ? this.mode : null;
  }
  /** Verdadeiro enquanto a demonstração dirige. */
  get showing(): boolean {
    return this.mode instanceof SchoolMode && this.mode.demo !== null;
  }
  get setup(): SetupParams {
    return this.showing ? this.demoSetup : this.port.setup();
  }
  get assists(): AssistConfig {
    return this.showing ? DEMO_ASSISTS : this.port.assists();
  }
  /** Comando em uso agora, do jogador ou da demonstração. */
  get active(): RawControls {
    return this.showing ? this.demoRaw : this.raw;
  }
  private get spawn(): TrackDef['spawn'] {
    return this.school?.view.lesson.def.spawn ?? this.track.spawn;
  }

  /** Volta à largada. Começa uma tentativa nova. */
  restart(): void {
    const { school } = this;
    if (school) this.demoSetup = { ...BASE_SETUP, ...school.view.lesson.def.setup };
    this.sim.reset(this.setup, this.spawn, 0, 1, this.place.weather);
    this.driver.reset();
    Object.assign(this.raw, neutralControls());
    Object.assign(this.demoRaw, neutralControls());
    this.sim.read(this.prev);
    this.sim.read(this.cur);
    this.mode.reset(this.cur);
    this.recorder.clear();
    this.runs.reset();
    this.transitions.reset();
    this.sub = this.flipped = this.driven = 0;
  }
  /** Zera o resumo mostrado no Laboratório: o ajuste mudou. */
  clearSummary(): void {
    this.cutSum = this.cutTime = 0;
    Object.assign(this.run, { maxAngle: 0, bandSeconds: 0, throttleCut: null });
  }

  /** Um passo da física. Não aloca, a não ser no quadro em que uma passada termina. */
  tick(): void {
    const mode = this.mode;
    const demo = mode instanceof SchoolMode ? mode.demo : null;
    const raw = demo ? this.demoRaw : this.raw;
    if (demo && !demo.control(this.cur, raw)) {
      (mode as SchoolMode).practice();
      this.restart();
      this.port.onPractice();
      return;
    }
    const before = this.prev;
    this.prev = this.cur;
    this.cur = before;
    const setup = demo ? this.demoSetup : this.port.setup();
    const assists = demo ? DEMO_ASSISTS : this.port.assists();
    this.sim.step(this.driver.update(raw, this.prev, setup, assists, DT));
    raw.shift = 0;
    this.sim.read(this.cur);
    if (!demo) this.summarize();
    // Eixo vertical do carro quase deitado
    const q = this.cur.rotation;
    this.flipped = 1 - 2 * (q.x * q.x + q.z * q.z) < 0.3 ? this.flipped + DT : 0;

    if (++this.sub < STEPS_PER_FRAME) return;
    this.sub = 0;
    const { frame } = this;
    frame.car = this.cur;
    frame.raw = raw;
    mode.step(frame);
    if (demo) return;
    this.driven++;
    this.recorder.push(frame, this.sim.props);
    if (this.place.mode === 'livre' && this.transitions.step(frame.car))
      this.port.onTransition(this.transitions.count);
    const run = this.runs.step(frame, assists, this.sim.props);
    if (run) this.port.onRun(run);
  }

  private summarize(): void {
    const { cur, raw, run } = this;
    const a = Math.abs(radToDeg(cur.driftAngle));
    if (a <= 10 || a >= 90 || cur.speed <= 4) return;
    run.maxAngle = Math.max(run.maxAngle, a);
    if (a >= 20 && a <= 45) run.bandSeconds += DT;
    if (raw.throttle > 0) {
      this.cutTime += DT;
      this.cutSum += (DT * this.driver.report.throttleCut) / raw.throttle;
      if (this.cutTime > 1) run.throttleCut = this.cutSum / this.cutTime;
    }
  }

  dispose(): void {
    this.sim.dispose();
  }
}
