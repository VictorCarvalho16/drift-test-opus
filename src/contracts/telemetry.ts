import type { AssistConfig, AssistReport } from './assists';
import type { CarSnapshot, RawControls } from './car';
import type { SetupParams } from './setup';
import type { Weather } from './world';

export const TELEMETRY_RATE = 60;
export const REPLAY_SECONDS = 30;

/** Um instante gravado. Só dados da física e dos comandos. */
export interface TelemetryFrame {
  car: CarSnapshot;
  raw: RawControls;
  assist: AssistReport;
}
/** Gravação a TELEMETRY_RATE. `read` copia para `out`, sem alocar. */
export interface TelemetryLog {
  /** Quadros guardados; 0 é o mais antigo. */
  readonly length: number;
  /** Se out já contém a pose do quadro previous, só aplica as mudanças seguintes. */
  propsAt?(index: number, out?: Float32Array, previous?: number): Float32Array | undefined;
  read(index: number, out: TelemetryFrame): void;
}

/** Resultado de uma passada pelo mesmo trecho. */
export interface RunMetrics {
  /** Tempo do trecho (s). */
  seconds: number;
  /** Tempo entre 20° e 45° (s). */
  driftSeconds: number;
  maxAngleDeg: number;
  meanAngleDeg: number;
  /** Desvio-padrão do ângulo em drift: menor = mais constante. */
  angleSpreadDeg: number;
  meanSpeedKmh: number;
  spins: number;
  hits: number;
  /** Fração do tempo com o esterço no batente. */
  steerAtLock: number;
  /** Parte do acelerador que as ajudas cortaram. */
  assistCut: number;
  points: number;
}
export interface Run {
  setup: SetupParams;
  assists: AssistConfig;
  trackId: string;
  weather: Weather;
  metrics: RunMetrics;
  log: TelemetryLog;
}
export interface CompareRow {
  id: keyof RunMetrics;
  label: string;
  unit: string;
  /** Média de cada lado. */
  a: number;
  b: number;
  /** `igual` quando a diferença cabe na variação entre tentativas. */
  better: 'a' | 'b' | 'igual';
}
/** Mesma grandeza dos dois lados, no eixo comum de posição no trecho (0 a 1). */
export interface CompareCurve {
  label: string;
  unit: string;
  a: Float32Array;
  b: Float32Array;
}
export interface Comparison {
  /** Falso até haver tentativas suficientes e comparáveis; `missing` diz o que falta. */
  ready: boolean;
  missing: string;
  changed: (keyof SetupParams)[];
  rows: CompareRow[];
  curves: CompareCurve[];
  /** Conclusão em uma ou duas frases, só com o que os dados sustentam. */
  summary: string;
}
