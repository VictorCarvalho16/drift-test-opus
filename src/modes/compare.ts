import {
  msToKmh,
  type AssistConfig,
  type CarSnapshot,
  type CompareCurve,
  type CompareRow,
  type Comparison,
  type ParamId,
  type Run,
  type RunMetrics,
  type SetupParams,
  type TelemetryFrame,
  type TelemetryLog,
  type TrackDef,
  type Weather,
} from '../contracts';
import { DriftMeter, FRAME } from './drift';
import { createFrame, Recorder } from './recorder';
import { angleFactor, ScoreKeeper } from './score';
import { SECTION_LIMIT, sectionFor, type Section, type SectionEvent } from './section';
import { nf, PARAM_NAMES } from './text';

export const MIN_RUNS = 3;
/** Pontos de cada curva: um a cada 1% do trecho. */
export const CURVE_POINTS = 101;
/** Esterço considerado no batente. */
const AT_LOCK = 0.97;

/** Mede uma passada gravada. */
export function measureRun(log: TelemetryLog, track: TrackDef): RunMetrics {
  const f = createFrame();
  const drift = new DriftMeter();
  const score = new ScoreKeeper(track);
  let speed = 0;
  let band = 0;
  let max = 0;
  let n = 0;
  let sum = 0;
  let square = 0;
  let spins = 0;
  let hits = 0;
  let known = 0;
  let lock = 0;
  let asked = 0;
  let cut = 0;
  for (let i = 0; i < log.length; i++) {
    log.read(i, f);
    const { car } = f;
    if (i === 0) {
      score.reset(car);
      known = car.body.hits;
    }
    drift.step(car);
    score.step(f);
    speed += car.speed;
    if (drift.abs >= 20 && drift.abs <= 45) band++;
    if (drift.abs < 90) max = Math.max(max, drift.abs);
    if (drift.drifting) {
      n++;
      sum += drift.abs;
      square += drift.abs * drift.abs;
    }
    if (drift.spun) spins++;
    if (car.body.hits !== known) {
      if (!car.body.hitCone) hits += Math.max(1, car.body.hits - known);
      known = car.body.hits;
    }
    if (Math.abs(car.input.steer) >= AT_LOCK) lock++;
    asked += f.raw.throttle;
    cut += f.assist.throttleCut;
  }
  score.settle();
  const total = Math.max(1, log.length);
  const mean = n ? sum / n : 0;
  return {
    seconds: log.length * FRAME,
    driftSeconds: band * FRAME,
    maxAngleDeg: max,
    meanAngleDeg: mean,
    angleSpreadDeg: n ? Math.sqrt(Math.max(0, square / n - mean * mean)) : 0,
    meanSpeedKmh: msToKmh(speed / total),
    spins,
    hits,
    steerAtLock: lock / total,
    assistCut: asked > 0 ? cut / asked : 0,
    points: score.view.total,
  };
}

/** As ajudas podem mudar sem reiniciar o carro, por isso são verificadas durante toda a passada. */
export interface RunContext {
  setup: SetupParams;
  assists: AssistConfig;
  weather: Weather;
}

/** Observa o carro e devolve uma `Run` a cada passada completa pelo trecho. */
export class RunTracker {
  readonly section: Section | null;
  private readonly tape = new Recorder(SECTION_LIMIT + 1);
  private start: RunContext | null = null;

  constructor(
    private readonly track: TrackDef,
    private readonly context: () => RunContext,
  ) {
    this.section = sectionFor(track);
  }
  /** Chamar quando o carro volta à largada. */
  reset(): void {
    this.start = null;
    this.tape.clear();
  }
  /** Evento do último quadro, para a interface. */
  event: SectionEvent = 'fora';

  /** A mudança invalida a passada mesmo se o jogador desfizer a troca antes da chegada. */
  checkAssists(assists: AssistConfig): boolean {
    if (!this.start || sameAssists(this.start.assists, assists)) return false;
    this.start = null;
    this.tape.clear();
    return true;
  }

  step(frame: TelemetryFrame, assists?: AssistConfig, props?: Float32Array): Run | null {
    if (!this.section) return null;
    this.event = this.section.step(frame.car);
    if (this.start) this.checkAssists(assists ?? this.context().assists);
    let run: Run | null = null;
    if (this.event === 'completou' && this.start) {
      this.tape.push(frame, props);
      const now = this.context();
      if (same(now, this.start)) {
        const log = this.tape.copy();
        run = {
          setup: { ...now.setup },
          assists: { ...now.assists },
          weather: now.weather,
          trackId: this.track.id,
          metrics: measureRun(log, this.track),
          log,
        };
      }
    }
    if (this.event === 'entrou' || this.event === 'completou') {
      const now = this.context();
      this.start = { setup: { ...now.setup }, assists: { ...now.assists }, weather: now.weather };
      this.tape.clear();
    } else if (this.event === 'cancelou' || this.event === 'fora') this.start = null;
    if (this.start) this.tape.push(frame, props);
    return run;
  }
}
const same = (a: RunContext, b: RunContext): boolean =>
  a.weather === b.weather &&
  changedParams(a.setup, b.setup).length === 0 &&
  sameAssists(a.assists, b.assists);
export const sameAssists = (a: AssistConfig, b: AssistConfig): boolean => {
  for (const key in a) {
    const id = key as keyof AssistConfig;
    if (a[id] !== b[id]) return false;
  }
  return true;
};

export const changedParams = (a: SetupParams, b: SetupParams): ParamId[] =>
  (Object.keys(a) as ParamId[]).filter((k) => a[k] !== b[k]);

interface RowDef {
  id: keyof RunMetrics;
  label: string;
  unit: string;
  /** Quanto o valor vale: maior é melhor. */
  worth(x: number): number;
  /** Diferença pequena demais para importar, mesmo sem variação entre tentativas. */
  floor: number;
  digits: number;
  /** Como dizer que o lado B ficou melhor e pior. */
  up: string;
  down: string;
}
const more = (x: number): number => x;
const less = (x: number): number => -x;
const ROWS: RowDef[] = [
  {
    id: 'seconds',
    label: 'Tempo no trecho',
    unit: 's',
    worth: less,
    floor: 0.1,
    digits: 1,
    up: 'o trecho ficou mais rápido',
    down: 'o trecho ficou mais lento',
  },
  {
    id: 'driftSeconds',
    label: 'Tempo entre 20° e 45°',
    unit: 's',
    worth: more,
    floor: 0.2,
    digits: 1,
    up: 'o drift ficou mais tempo na faixa boa',
    down: 'o drift ficou menos tempo na faixa boa',
  },
  {
    id: 'meanAngleDeg',
    label: 'Ângulo médio',
    unit: '°',
    worth: angleFactor,
    floor: 1,
    digits: 0,
    up: 'o ângulo médio ficou melhor',
    down: 'o ângulo médio ficou pior',
  },
  {
    id: 'maxAngleDeg',
    label: 'Ângulo máximo',
    unit: '°',
    worth: angleFactor,
    floor: 2,
    digits: 0,
    up: 'o ângulo máximo ficou melhor',
    down: 'o ângulo máximo ficou pior',
  },
  {
    id: 'angleSpreadDeg',
    label: 'Oscilação do ângulo',
    unit: '°',
    worth: less,
    floor: 0.5,
    digits: 1,
    up: 'o ângulo oscilou menos',
    down: 'o ângulo oscilou mais',
  },
  {
    id: 'meanSpeedKmh',
    label: 'Velocidade média',
    unit: 'km/h',
    worth: more,
    floor: 1,
    digits: 0,
    up: 'o carro andou mais rápido',
    down: 'o carro andou mais devagar',
  },
  {
    id: 'spins',
    label: 'Rodadas',
    unit: '',
    worth: less,
    floor: 0.3,
    digits: 1,
    up: 'o carro rodou menos',
    down: 'o carro rodou mais',
  },
  {
    id: 'hits',
    label: 'Batidas',
    unit: '',
    worth: less,
    floor: 0.3,
    digits: 1,
    up: 'houve menos batidas',
    down: 'houve mais batidas',
  },
  {
    id: 'steerAtLock',
    label: 'Tempo com o volante no batente',
    unit: '%',
    worth: less,
    floor: 0.02,
    digits: 0,
    up: 'o volante encostou menos no batente',
    down: 'o volante encostou mais no batente',
  },
  {
    id: 'assistCut',
    label: 'Acelerador cortado pelas ajudas',
    unit: '%',
    worth: less,
    floor: 0.02,
    digits: 0,
    up: 'as ajudas cortaram menos o acelerador',
    down: 'as ajudas cortaram mais o acelerador',
  },
  {
    id: 'points',
    label: 'Pontos',
    unit: '',
    worth: more,
    floor: 20,
    digits: 0,
    up: 'a passada rendeu mais pontos',
    down: 'a passada rendeu menos pontos',
  },
];

const CURVES: { label: string; unit: string; of(f: TelemetryFrame): number }[] = [
  { label: 'Ângulo', unit: '°', of: (f) => Math.abs((f.car.driftAngle * 180) / Math.PI) },
  { label: 'Velocidade', unit: 'km/h', of: (f) => msToKmh(f.car.speed) },
  { label: 'Acelerador', unit: '%', of: (f) => f.car.input.throttle * 100 },
  { label: 'Volante', unit: '%', of: (f) => f.car.input.steer * 100 },
  {
    label: 'Uso dos pneus traseiros',
    unit: '%',
    of: (f) => ((f.car.wheels[2].peakUse + f.car.wheels[3].peakUse) / 2) * 100,
  },
];

/** Compara as passadas do lado A com as do lado B, no mesmo trecho. */
export function compareRuns(a: readonly Run[], b: readonly Run[], track: TrackDef): Comparison {
  const changed = a.length && b.length ? changedParams(a[0].setup, b[0].setup) : [];
  const out: Comparison = { ready: false, missing: '', changed, rows: [], curves: [], summary: '' };
  out.missing = mismatch(a, b, track);
  if (out.missing) {
    out.summary = 'Ainda não dá para concluir.';
    return out;
  }
  const few = Math.min(a.length, b.length) < MIN_RUNS;
  if (a.length && b.length) {
    out.rows = ROWS.map((r) => row(r, a, b, few));
    out.curves = curves(a, b, track);
  }
  if (few) {
    const need = (name: string, n: number): string =>
      n >= MIN_RUNS ? '' : `${name}: ${n} de ${MIN_RUNS} passadas`;
    out.missing = `Faltam passadas. ${[need('A', a.length), need('B', b.length)].filter(Boolean).join('; ')}.`;
    out.summary = 'Ainda não dá para concluir.';
    return out;
  }
  out.ready = true;
  out.summary = summarize(out, a, b);
  return out;
}

/** Por que as passadas não podem ser comparadas; vazio quando podem. */
function mismatch(a: readonly Run[], b: readonly Run[], track: TrackDef): string {
  const all = [...a, ...b];
  if (all.some((r) => r.trackId !== track.id)) return 'As passadas são de áreas diferentes.';
  const first = all[0];
  if (!first) return '';
  if (all.some((r) => r.weather !== first.weather)) return 'As passadas foram feitas em climas diferentes.';
  if (all.some((r) => !sameAssists(r.assists, first.assists)))
    return 'As ajudas de direção não eram as mesmas. Elas podem esconder o efeito do ajuste: repita com as mesmas ajudas.';
  for (const side of [a, b])
    if (side.some((r) => changedParams(r.setup, side[0].setup).length > 0))
      return 'O ajuste mudou entre as passadas do mesmo lado.';
  if (all.some((r) => sideOf(r.log, track) !== sideOf(first.log, track)))
    return 'As voltas no círculo foram para lados diferentes. Repita para o mesmo lado.';
  return '';
}

/** Sentido da volta: +1 para a esquerda. No circuito, sempre +1. */
function sideOf(log: TelemetryLog, track: TrackDef): number {
  if (track.route || !track.circles[0] || log.length < 2) return 1;
  const f = createFrame();
  const c = track.circles[0];
  const quarter = Math.max(1, Math.floor(log.length / 8));
  let turn = 0;
  let before = 0;
  for (let i = 0; i < log.length; i += quarter) {
    log.read(i, f);
    const now = Math.atan2(f.car.position.x - c.x, f.car.position.z - c.z);
    const d = now - before;
    if (i > 0) turn += d - Math.PI * 2 * Math.round(d / (Math.PI * 2));
    before = now;
  }
  return turn >= 0 ? 1 : -1;
}

function row(def: RowDef, a: readonly Run[], b: readonly Run[], few: boolean): CompareRow {
  const x = a.map((r) => r.metrics[def.id]);
  const y = b.map((r) => r.metrics[def.id]);
  const ma = mean(x);
  const mb = mean(y);
  // Uma diferença só conta quando é maior que a distância entre a melhor e a pior tentativa de cada lado
  const variation = Math.max(def.floor, range(x), range(y));
  let better: CompareRow['better'] = 'igual';
  if (!few && Math.abs(mb - ma) > variation) {
    const gain = def.worth(mb) - def.worth(ma);
    if (Math.abs(gain) > 1e-6) better = gain > 0 ? 'b' : 'a';
  }
  const scale = def.unit === '%' ? 100 : 1;
  return { id: def.id, label: def.label, unit: def.unit, a: ma * scale, b: mb * scale, better };
}
const mean = (v: number[]): number => v.reduce((s, x) => s + x, 0) / v.length;
const range = (v: number[]): number => Math.max(...v) - Math.min(...v);

function curves(a: readonly Run[], b: readonly Run[], track: TrackDef): CompareCurve[] {
  const pa = average(a, track);
  const pb = average(b, track);
  return CURVES.map((c, i) => ({ label: c.label, unit: c.unit, a: pa[i], b: pb[i] }));
}

/** Média das passadas em cada ponto do trecho. */
function average(runs: readonly Run[], track: TrackDef): Float32Array[] {
  const sum = CURVES.map(() => new Float32Array(CURVE_POINTS));
  for (const run of runs) {
    const one = alignRun(run.log, track);
    for (let c = 0; c < sum.length; c++)
      for (let i = 0; i < CURVE_POINTS; i++) sum[c][i] += one[c][i] / runs.length;
  }
  return sum;
}

/** Lê a passada em pontos fixos do trecho (0 a 100%), interpolando entre quadros. */
export function alignRun(log: TelemetryLog, track: TrackDef): Float32Array[] {
  const out = CURVES.map(() => new Float32Array(CURVE_POINTS));
  const section = sectionFor(track);
  if (!section || log.length < 2) return out;
  const f = createFrame();
  const side = sideOf(log, track);
  const before = new Float64Array(CURVES.length);
  log.read(0, f);
  section.begin(f.car, side);
  CURVES.forEach((c, k) => {
    before[k] = c.of(f);
    out[k][0] = before[k];
  });
  let at = 0;
  let next = 1;
  for (let i = 1; i < log.length && next < CURVE_POINTS; i++) {
    log.read(i, f);
    const event = section.step(f.car);
    const p = event === 'completou' ? 1 : section.position;
    // Quem recua no trecho não reescreve o que já passou
    while (next < CURVE_POINTS && p >= next / (CURVE_POINTS - 1)) {
      const t = p > at ? (next / (CURVE_POINTS - 1) - at) / (p - at) : 1;
      CURVES.forEach((c, k) => (out[k][next] = before[k] + (c.of(f) - before[k]) * t));
      next++;
    }
    if (p > at) {
      at = p;
      CURVES.forEach((c, k) => (before[k] = c.of(f)));
    }
  }
  for (; next < CURVE_POINTS; next++) CURVES.forEach((_, k) => (out[k][next] = before[k]));
  return out;
}

const show = (def: RowDef, x: number): string => {
  const v = nf(x, def.digits);
  return def.unit === '' ? v : def.unit === '°' || def.unit === '%' ? v + def.unit : `${v} ${def.unit}`;
};

/** Só afirma o que passou da variação entre tentativas. */
function summarize(c: Comparison, a: readonly Run[], b: readonly Run[]): string {
  const found: { size: number; text: string }[] = [];
  for (const r of c.rows) {
    if (r.better === 'igual') continue;
    const def = ROWS.find((d) => d.id === r.id)!;
    const spread = Math.max(
      def.floor,
      range(a.map((x) => x.metrics[def.id])),
      range(b.map((x) => x.metrics[def.id])),
    );
    found.push({
      size: Math.abs(r.b - r.a) / (def.unit === '%' ? spread * 100 : spread),
      text: `${r.better === 'b' ? def.up : def.down} (${show(def, r.a)} → ${show(def, r.b)})`,
    });
  }
  if (found.length === 0)
    return 'Nenhuma diferença passou da variação entre as suas tentativas. Com estes dados, A e B são iguais.';
  found.sort((x, y) => y.size - x.size);
  const facts = `Em B, ${found
    .slice(0, 2)
    .map((f) => f.text)
    .join(' e ')}.`;
  if (c.changed.length === 0)
    return `${facts} O ajuste é o mesmo dos dois lados: a diferença vem da condução, não do carro.`;
  if (c.changed.length > 1)
    return `${facts} Mudaram ${c.changed.length} ajustes de uma vez, então não dá para saber qual deles causou.`;
  return `${facts} Só mudou ${PARAM_NAMES[c.changed[0]]}: é a explicação provável.`;
}

/** Posição do carro no trecho em cada quadro de uma passada, para o mapa e o fantasma. */
export function positionsOf(log: TelemetryLog, track: TrackDef): Float32Array {
  const out = new Float32Array(log.length);
  const section = sectionFor(track);
  if (!section || log.length === 0) return out;
  const f = createFrame();
  log.read(0, f);
  section.begin(f.car as CarSnapshot, sideOf(log, track));
  for (let i = 1; i < log.length; i++) {
    log.read(i, f);
    out[i] = section.step(f.car) === 'completou' ? 1 : section.position;
  }
  return out;
}
