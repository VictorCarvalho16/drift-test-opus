import type { CornerGrade } from '../modes';
import type {
  AssistConfig,
  AssistId,
  AssistPreset,
  Backend,
  CoachMessage,
  DetailChoice,
  Comparison,
  LessonDef,
  LessonView,
  ModeId,
  ParamId,
  Quality,
  SetupDoc,
  SetupParams,
  Sharpness,
  Weather,
} from '../contracts';
import type { Action, PhotoTap } from '../input';

export type Tab = 'modos' | 'ajustes' | 'replay' | 'comparar' | 'ajudas' | 'opcoes';
export type LabLevel = 'basico' | 'avancado' | 'salvos';
/** Quanto o painel mostra: só o básico, o básico com ângulo e objetivo, ou tudo. */
export type HudProfile = 'imersivo' | 'padrao' | 'telemetria';
/** Bloco com volante, pedais e freio de mão: segue o perfil, ou vale em todos. */
export type InputPanel = 'perfil' | 'sempre' | 'nunca';
export interface Options {
  quality: Quality;
  smoke: DetailChoice;
  shadow: DetailChoice;
  sharpness: Sharpness;
  backend: Backend;
  volume: number;
  /** Menos movimento de câmera. */
  calm: boolean;
  hudScale: number;
  hudProfile: HudProfile;
  inputPanel: InputPanel;
  /** Quadros por segundo no painel. */
  showFps: boolean;
  /** Carro 3D ao lado dos ajustes. */
  showCar: boolean;
  /** Câmera que antecipa a curva, de 0 a 1. */
  lookAhead: number;
  /** Inclinação da carroceria ampliada na tela. */
  lean: boolean;
  /** Empurrão da câmera nas batidas. */
  impact: boolean;
  /** Desfoque de movimento no replay. */
  motionBlur: boolean;
  /** Desenhos parados e telas sem transição. */
  still: boolean;
  /** Avisos do painel sem troca rápida de cor. */
  steady: boolean;
  /** Zona morta do analógico, de 0 a 0,3. */
  deadzone: number;
  /** Força da vibração do controle, de 0 a 1. */
  rumble: number;
}
/** Resumo do que aconteceu desde a última troca de ajuste. */
export interface RunSummary {
  maxAngle: number;
  bandSeconds: number;
  /** Fração média do acelerador cortada pelas ajudas durante o drift; nulo sem drift. */
  throttleCut: number | null;
}
export interface PresetView {
  id: string;
  name: string;
  purpose: string;
  weather: Weather;
  params: SetupParams;
}
export interface Place {
  mode: ModeId;
  area: string;
  weather: Weather;
  lesson: number;
}
export interface QuizState {
  index: number;
  total: number;
  text: string;
  options: readonly string[];
}
export interface LessonState {
  view: LessonView;
  hasDemo: boolean;
  quiz: QuizState | null;
  /** Já houve condução desde que a lição abriu. */
  started: boolean;
}
export interface ScoreState {
  total: number;
  best: number;
  lastLap: number;
  /** Nota de 0 a 100 da volta atual; 0 sem drift. */
  grade: number;
}

/** Uma grandeza ao longo do tempo, já reduzida para caber na tela. */
export interface Series {
  id: string;
  label: string;
  unit: string;
  lines: { name: string; data: Float32Array }[];
  range: [number, number];
  /** Faixa boa, quando existe. */
  band?: [number, number];
}
export type Align = 'instante' | 'lugar';
export interface ReplayState {
  source: 'ultima' | 'comparacao';
  title: string;
  /** Duração (s). */
  seconds: number;
  playing: boolean;
  camera: string;
  series: Series[];
  /** Instante explicado pelo treinador, na mesma linha do tempo; nulo se já saiu da gravação. */
  mark: number | null;
  /** Presente quando há fantasma. */
  align: Align | null;
  /** Instantes das trocas de lado controladas. */
  swaps: number[];
  /** Nota de cada curva percorrida inteira. */
  corners: CornerGrade[];
}
/** Posição do cursor do replay. Os gráficos escutam sem redesenhar a tela inteira. */
export class Cursor {
  time = 0;
  private readonly listeners = new Set<(t: number) => void>();
  set(t: number): void {
    this.time = t;
    for (const f of this.listeners) f(t);
  }
  listen(f: (t: number) => void): () => void {
    this.listeners.add(f);
    f(this.time);
    return () => this.listeners.delete(f);
  }
}

export type AbStep = 'inicio' | 'a' | 'mudar' | 'b' | 'pronto';
export interface AbState {
  step: AbStep;
  need: number;
  a: { count: number; setup: SetupParams | null };
  b: { count: number; setup: SetupParams | null };
  /** Onde a comparação começou. */
  where: string;
  how: string;
  /** Por que a passada de agora não contaria; vazio quando contaria. */
  blocked: string;
  result: Comparison | null;
}

export interface KeyRow {
  id: Action;
  name: string;
  keys: { label: string; fixed: boolean }[];
  changed: boolean;
}
/** O que a tela de teclas está esperando. */
export interface KeyCapture {
  action: Action;
  slot: number;
  /** Tecla já usada por outra ação: a tela pergunta antes de trocar. */
  conflict: { code: string; key: string; owner: string } | null;
  message: string;
}
export interface PadState {
  name: string;
  steer: number;
  throttle: number;
  brake: number;
  /** O navegador deixa este controle vibrar? */
  shakes: boolean;
}

export interface PhotoState {
  /** Entrou dirigindo: sair volta a dirigir, e não ao menu. */
  driving: boolean;
  /** Só a imagem na tela. */
  hidden: boolean;
  /** Gerando a imagem. */
  busy: boolean;
  zoom: number;
  /** A câmera já andou: no celular, a explicação dá lugar à imagem. */
  moved: boolean;
  /** Endereço da última foto, para a miniatura. */
  shot: string | null;
  note: string;
  failed: boolean;
}

export interface MenuState {
  screen: 'carregando' | 'inicio' | 'menu' | 'nenhuma' | 'erro' | 'medicao' | 'foto';
  tab: Tab;
  message: string;
  /** Resultado da última ação de guardar, importar ou copiar. */
  notice: { text: string; bad: boolean } | null;

  draft: SetupParams;
  applied: SetupParams;
  previous: SetupParams | null;
  level: LabLevel;
  /** Ajuste do Avançado que deve abrir, quando o treinador sugere um. */
  focus: ParamId | null;
  /** Ajustes mostrados no carro; vazio mostra o carro inteiro. */
  part: readonly ParamId[];
  presets: readonly PresetView[];
  garage: readonly SetupDoc[];

  place: Place;
  areas: readonly { id: string; name: string; note: string }[];
  lessons: readonly { def: LessonDef; done: boolean }[];
  lesson: LessonState | null;
  score: ScoreState | null;

  coach: CoachMessage | null;
  replay: ReplayState | null;
  /** Presente só no modo foto. */
  photo: PhotoState | null;
  ab: AbState;

  preset: AssistPreset | null;
  assists: AssistConfig;
  options: Options;
  keys: readonly KeyRow[];
  capture: KeyCapture | null;
  /** Ações que ficaram sem tecla. */
  unbound: readonly string[];
  padHelp: readonly [string, string][];

  run: RunSummary;
  credit: string;
  /** Celular ou tablet: mostra botões em vez de teclas. */
  touch: boolean;
  /** O medidor recarrega a página com parâmetros, o que a versão publicada não permite. */
  canBenchmark: boolean;
  /** Vídeo em uso de fato, que pode diferir do pedido. */
  activeBackend: Backend;
}

export interface MenuActions {
  start(): void;
  startSchool(): void;
  resume(): void;
  tab(t: Tab): void;

  go(p: Partial<Place>): void;
  openLesson(n: number): void;
  drive(what: 'demo' | 'pratica'): void;
  answer(option: number): void;

  level(l: LabLevel): void;
  openParam(id: ParamId): void;
  /** Mostra no carro as peças destes ajustes. */
  look(ids: readonly ParamId[]): void;
  /** Gira a câmera em volta do carro (graus). */
  turn(deg: number): void;
  draft(p: Partial<SetupParams>): void;
  apply(): void;
  swapPrevious(): void;
  restoreBase(): void;
  undo(): void;
  saveSetup(name: string): void;
  removeSetup(index: number): void;
  exportText(index: number | null): string;
  importText(text: string): void;
  copy(text: string): Promise<boolean>;
  download(name: string, text: string): void;

  seek(t: number): void;
  play(on: boolean): void;
  replayCamera(): void;
  align(a: Align): void;
  explain(): void;
  replayLast(): void;

  openPhoto(): void;
  photo(a: PhotoTap): void;
  photoZoom(zoom: number): void;

  abStart(): void;
  abReset(): void;
  abGhost(): void;

  preset(p: AssistPreset): void;
  assist(id: AssistId, on: boolean): void;
  option(o: Partial<Options>): void;
  captureKey(a: Action, slot: number): void;
  swapKey(yes: boolean): void;
  resetKeys(): void;
  pad(): PadState | null;

  reload(): void;
  benchmark(): void;
  copyBench(): void;
  leaveBenchmark(): void;
}
