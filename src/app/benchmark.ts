import type { RouteLine } from '../modes';
import {
  radToDeg,
  type Backend,
  type CarSnapshot,
  type Quality,
  type RawControls,
  type Weather,
} from '../contracts';

/** O terceiro campo leva a medida ao Farol Velho, naquele clima; sem ele, é o Pátio seco. */
export const BENCH_STEPS: [Backend, Quality, Weather?][] = [
  ['webgpu', 'alto'],
  ['webgpu', 'medio'],
  ['webgpu', 'baixo'],
  ['webgl', 'alto'],
  ['webgpu', 'alto', 'seco'],
  ['webgpu', 'alto', 'molhado'],
];
const KEY = 'porto-jacui.bench';
const WARMUP = 5;
const MEASURE = 9;
/** Medidas seguidas da mesma cena: a diferença entre elas é a margem de erro. */
const RUNS = 3;

export interface BenchResult {
  valido: boolean;
  problemas: string[];
  pedido: string;
  backend: string;
  resolucao: string;
  segundos: number;
  quadros: number;
  fpsMedio: number;
  fps1pctLow: number;
  cpuMsMediana: number;
  quadroMsP95: number;
  gpuMsMediana: number | null;
  gpuMsP95: number | null;
  /** Mediana da GPU em cada medida, na ordem. */
  gpuMsPorMedida: (number | null)[];
  drawCalls: number;
  triangulos: number;
  placa: string;
  navegador: string;
}
export const benchResults = (): BenchResult[] =>
  JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as BenchResult[];
export const clearBench = (): void => sessionStorage.removeItem(KEY);

/** Valor que a fração `q` das leituras não passa. */
export const quantile = (a: readonly number[], q: number): number =>
  [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
const median = (a: readonly number[]): number => quantile(a, 0.5);
const round = (x: number, d = 1): number => Number(x.toFixed(d));

/** Média e 1% low: média dos 1% de quadros mais lentos, convertida em FPS. */
export function frameStats(ms: number[]): { avg: number; low: number } {
  const sum = ms.reduce((a, b) => a + b, 0);
  const worst = [...ms].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(ms.length / 100)));
  return { avg: (1000 * ms.length) / sum, low: (1000 * worst.length) / worst.reduce((a, b) => a + b, 0) };
}

/** Contador do painel: últimos 5 segundos, com texto novo duas vezes por segundo. */
export class FpsMeter {
  private readonly ms: number[] = [];
  private total = 0;
  private wait = 0;

  clear(): void {
    this.ms.length = this.total = this.wait = 0;
  }
  /** Texto para mostrar, ou nulo se ainda não é hora de trocar. */
  frame(ms: number): string | null {
    this.ms.push(ms);
    this.total += ms;
    while (this.total > 5000 && this.ms.length > 1) this.total -= this.ms.shift()!;
    this.wait += ms;
    if (this.wait < 500) return null;
    this.wait = 0;
    const { avg, low } = frameStats(this.ms);
    return `${Math.round(avg)} FPS ↓${Math.round(low)}`;
  }
}

function gpuName(): string {
  const gl = document.createElement('canvas').getContext('webgl2');
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'não informada';
}

/** Uma medição: dirige sozinha, espera aquecer e guarda o tempo de cada quadro. */
export class Benchmark {
  private clock = 0;
  private readonly frames: number[] = [];
  private readonly cpu: number[] = [];
  /** Leituras da placa, separadas por medida. */
  private readonly gpu: number[][] = Array.from({ length: RUNS }, () => []);
  private hidden = false;

  constructor(
    private readonly step: number,
    private readonly scale = 1,
  ) {}

  /** No circuito: segue o eixo a uns 30 km/h, sem bater, para a cena passar inteira pela câmera. */
  follow(raw: RawControls, s: CarSnapshot, route: RouteLine): void {
    route.follow(s.position.x, s.position.z);
    const ahead = route.pose(route.s + 7);
    const bearing = Math.atan2(ahead.x - s.position.x, ahead.z - s.position.z);
    const off = Math.atan2(Math.sin(bearing - s.heading), Math.cos(bearing - s.heading));
    raw.steer = Math.max(-1, Math.min(1, off * 3));
    raw.throttle = s.speed < 9 ? 0.5 : 0;
    raw.brake = s.speed > 11 ? 0.5 : 0;
    raw.handbrake = raw.clutch = raw.shift = 0;
  }

  /** Larga, puxa o freio de mão e segura um drift em volta de 32°. */
  drive(raw: RawControls, s: CarSnapshot): void {
    const a = radToDeg(s.driftAngle);
    const go = s.time > 3;
    raw.throttle = go && s.time < 3.35 ? 0 : 1;
    raw.handbrake = go && s.time < 3.35 ? 1 : 0;
    raw.steer = !go ? 0 : a < 30 ? 1 : a > 36 ? -1 : 0;
    raw.brake = raw.clutch = raw.shift = 0;
  }
  get wantsGpu(): boolean {
    return this.measuring && this.frames.length % 3 === 0;
  }
  private get measuring(): boolean {
    return this.clock > WARMUP * this.scale;
  }
  gpuTime = (ms: number | null): void => {
    if (ms === null) return;
    const run = Math.floor((this.clock / this.scale - WARMUP) / MEASURE);
    this.gpu[Math.min(RUNS - 1, Math.max(0, run))].push(ms);
  };

  /** Devolve verdadeiro quando terminou. `frameMs` é o intervalo real entre quadros, sem corte. */
  frame(frameMs: number, cpuMs: number): boolean {
    this.clock += frameMs / 1000;
    if (document.hidden) this.hidden = true;
    if (this.measuring) {
      this.frames.push(frameMs);
      this.cpu.push(cpuMs);
    }
    return this.clock > (WARMUP + MEASURE * RUNS) * this.scale;
  }

  finish(view: {
    backend: Backend;
    problems: string[];
    stats: { width: number; height: number; drawCalls: number; triangles: number };
  }): void {
    const [backend, quality, farol] = BENCH_STEPS[this.step];
    const { avg, low } = frameStats(this.frames);
    const problems = [...view.problems];
    if (view.backend !== backend) problems.push(`O navegador não abriu em ${backend}.`);
    if (this.hidden) problems.push('A janela ficou escondida durante a medição.');
    const { stats } = view;
    const gpu = this.gpu.flat();
    const r: BenchResult = {
      valido: problems.length === 0,
      problemas: problems,
      pedido: `${backend} ${quality}${farol ? ` farol ${farol}` : ''}`,
      backend: view.backend,
      resolucao: `${stats.width}x${stats.height}`,
      segundos: MEASURE * RUNS * this.scale,
      quadros: this.frames.length,
      fpsMedio: round(avg),
      fps1pctLow: round(low),
      cpuMsMediana: round(median(this.cpu), 2),
      quadroMsP95: round(quantile(this.frames, 0.95), 2),
      gpuMsMediana: gpu.length ? round(median(gpu), 2) : null,
      gpuMsP95: gpu.length ? round(quantile(gpu, 0.95), 2) : null,
      gpuMsPorMedida: this.gpu.map((g) => (g.length ? round(median(g), 2) : null)),
      drawCalls: stats.drawCalls,
      triangulos: stats.triangles,
      placa: gpuName(),
      navegador: navigator.userAgent,
    };
    sessionStorage.setItem(KEY, JSON.stringify([...benchResults(), r]));
  }
}

export const benchSummary = (list: BenchResult[]): string =>
  [
    ...list.map(
      (r) =>
        `${r.valido ? '' : 'INVÁLIDO  '}${r.pedido} ${r.resolucao}\n  ${r.fpsMedio} FPS, 1% low ${r.fps1pctLow}, CPU ${r.cpuMsMediana} ms, GPU ${r.gpuMsMediana ?? '?'} ms (p95 ${r.gpuMsP95 ?? '?'})${r.problemas.length ? `\n  ${r.problemas.join(' ')}` : ''}`,
    ),
    `Placa: ${list[0]?.placa ?? '?'}`,
  ].join('\n');
