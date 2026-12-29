import {
  createSnapshot,
  isAutoClutch,
  radToDeg,
  msToKmh,
  TELEMETRY_RATE,
  type CarSnapshot,
  type Run,
  type SetupParams,
  type TelemetryFrame,
  type TelemetryLog,
  type TrackDef,
} from '../contracts';
import { createFrame, positionsOf } from '../modes';
import type { Align, Series } from '../ui';

/** Pontos por gráfico: 30 s cabem em 12 leituras por segundo. */
const POINTS = 360;

const SERIES: {
  id: string;
  fullRate?: boolean;
  label: string;
  unit: string;
  range: [number, number];
  band?: [number, number];
  lines: { name: string; of(f: TelemetryFrame): number }[];
}[] = [
  {
    id: 'angulo',
    label: 'Ângulo de drift',
    unit: '°',
    range: [0, 90],
    band: [20, 45],
    lines: [{ name: 'Ângulo', of: (f) => Math.abs(radToDeg(f.car.driftAngle)) }],
  },
  {
    id: 'velocidade',
    label: 'Velocidade',
    unit: 'km/h',
    range: [0, 120],
    lines: [{ name: 'Velocidade', of: (f) => msToKmh(f.car.speed) }],
  },
  {
    id: 'pedais',
    label: 'Pedais',
    unit: '%',
    range: [0, 100],
    lines: [
      { name: 'Acelerador', of: (f) => f.car.input.throttle * 100 },
      { name: 'Freio', of: (f) => f.car.input.brake * 100 },
    ],
  },
  {
    id: 'embreagem',
    fullRate: true,
    label: 'Embreagem',
    unit: '%',
    range: [0, 100],
    lines: [
      { name: 'Aplicada', of: (f) => f.car.input.clutch * 100 },
      { name: 'Auto', of: (f) => (isAutoClutch(f.car.input, f.raw) ? f.car.input.clutch * 100 : 0) },
    ],
  },
  {
    id: 'mao',
    fullRate: true,
    label: 'Freio de mão',
    unit: '%',
    range: [0, 100],
    lines: [{ name: 'Freio de mão', of: (f) => f.car.input.handbrake * 100 }],
  },
  {
    id: 'volante',
    label: 'Volante (+ esquerda, − direita)',
    unit: '%',
    range: [-100, 100],
    lines: [{ name: 'Volante', of: (f) => f.car.input.steer * 100 }],
  },
  {
    id: 'pneus',
    label: 'Uso dos pneus (100% é o pico)',
    unit: '%',
    range: [0, 300],
    lines: [
      { name: 'Frente', of: (f) => ((f.car.wheels[0].peakUse + f.car.wheels[1].peakUse) / 2) * 100 },
      { name: 'Trás', of: (f) => ((f.car.wheels[2].peakUse + f.car.wheels[3].peakUse) / 2) * 100 },
    ],
  },
  {
    id: 'peso',
    label: 'Peso na frente',
    unit: '%',
    range: [20, 80],
    lines: [{ name: 'Peso na frente', of: (f) => frontShare(f.car) * 100 }],
  },
  {
    id: 'ajuda',
    label: 'Acelerador cortado pelas ajudas',
    unit: '%',
    range: [0, 100],
    lines: [{ name: 'Corte', of: (f) => f.assist.throttleCut * 100 }],
  },
];
function frontShare(car: CarSnapshot): number {
  const [a, b, c, d] = car.wheels;
  const all = a.load + b.load + c.load + d.load;
  return all > 1 ? (a.load + b.load) / all : 0.5;
}

/** Reduz a gravação ao que cabe em um gráfico. */
export function buildSeries(log: TelemetryLog): Series[] {
  const n = Math.min(POINTS, log.length);
  const f = createFrame();
  const out = SERIES.map((s) => ({
    id: s.id,
    label: s.label,
    unit: s.unit,
    range: [...s.range] as [number, number],
    ...(s.band ? { band: s.band } : {}),
    lines: s.lines.map((l) => ({ name: l.name, data: new Float32Array(s.fullRate ? log.length : n) })),
  }));
  // Leia uma vez por quadro. Um toque de embreagem ou freio de mão
  // pode durar uma única amostra entre dois pontos dos demais gráficos.
  let point = 0;
  for (let i = 0; i < log.length; i++) {
    log.read(i, f);
    const sample = i === Math.round((point / Math.max(1, n - 1)) * (log.length - 1));
    SERIES.forEach((s, k) => {
      if (s.fullRate || sample)
        s.lines.forEach((l, j) => (out[k].lines[j].data[s.fullRate ? i : point] = l.of(f)));
    });
    if (sample) point++;
  }
  const speed = out[1];
  speed.range[1] = Math.max(60, Math.ceil(Math.max(...speed.lines[0].data) / 20) * 20);
  return out;
}

export interface Tape {
  log: TelemetryLog;
  setup: SetupParams;
}
export const tapeOf = (run: Run): Tape => ({ log: run.log, setup: run.setup });

/** Toca uma gravação no mundo 3D, com um segundo carro opcional. `advance` e `seek` não alocam. */
export class Replay {
  readonly a: CarSnapshot = createSnapshot();
  readonly b: CarSnapshot = createSnapshot();
  /** Fração entre `a` e `b`. */
  k = 0;
  props: Float32Array | undefined;
  private propsIndex = -1;
  playing = false;
  align: Align = 'instante';
  /** Quadro atual, com fração. */
  private at = 0;
  readonly ghost: CarSnapshot | null;
  readonly series: Series[];
  /** Tempo da simulação no primeiro quadro. */
  readonly start: number;
  private readonly frameA = createFrame();
  private readonly frameB = createFrame();
  private readonly frameG = createFrame();
  private readonly places: Float32Array | null = null;
  private readonly otherPlaces: Float32Array | null = null;
  private last = 0;

  constructor(
    readonly main: Tape,
    readonly other: Tape | null,
    track: TrackDef,
  ) {
    this.frameA.car = this.a;
    this.frameB.car = this.b;
    this.ghost = other ? this.frameG.car : null;
    if (other) {
      this.places = positionsOf(main.log, track);
      this.otherPlaces = positionsOf(other.log, track);
    }
    this.series = buildSeries(main.log);
    main.log.read(0, this.frameA);
    this.start = this.a.time;
    this.seek(0);
  }
  /** Duração (s). */
  get seconds(): number {
    return Math.max(0, this.main.log.length - 1) / TELEMETRY_RATE;
  }
  get time(): number {
    return this.at / TELEMETRY_RATE;
  }

  seek(t: number): void {
    this.at = Math.min(this.main.log.length - 1, Math.max(0, t * TELEMETRY_RATE));
    this.read();
  }
  /** Anda `dt` segundos. Devolve falso quando chega ao fim. */
  advance(dt: number): boolean {
    if (!this.playing) return true;
    this.at += dt * TELEMETRY_RATE;
    const end = this.main.log.length - 1;
    if (this.at >= end) {
      this.at = end;
      this.playing = false;
    }
    this.read();
    return this.playing;
  }
  play(on: boolean): void {
    if (on && this.at >= this.main.log.length - 1) this.at = 0;
    this.playing = on;
    this.read();
  }

  private read(): void {
    const { log } = this.main;
    const i = Math.floor(this.at);
    this.props = log.propsAt?.(i, this.props, this.propsIndex);
    this.propsIndex = i;
    log.read(i, this.frameA);
    log.read(Math.min(log.length - 1, i + 1), this.frameB);
    this.k = this.at - i;
    if (this.other) this.other.log.read(this.ghostIndex(i), this.frameG);
  }
  private ghostIndex(i: number): number {
    const n = this.other!.log.length;
    if (this.align === 'instante') return Math.min(n - 1, i);
    const want = this.places![i];
    const list = this.otherPlaces!;
    // Continua de onde parou; volta ao começo quando o cursor recua
    let j = Math.min(this.last, n - 1);
    if (list[j] > want) j = 0;
    while (j < n - 1 && list[j] < want) j++;
    this.last = j;
    return j;
  }
}
