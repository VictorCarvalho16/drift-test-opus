import {
  createAssistReport,
  createSnapshot,
  neutralControls,
  radToDeg,
  TELEMETRY_RATE,
  type TelemetryFrame,
  type TelemetryLog,
} from '../contracts';

export const RATE = TELEMETRY_RATE;
/** Segundos para quadros. */
export const fr = (seconds: number): number => Math.round(seconds * RATE);

/** Um drift: do quadro em que o ângulo firma ao quadro em que acaba. */
export interface Drift {
  from: number;
  to: number;
  side: 1 | -1;
  end: 'rodou' | 'endireitou' | 'trocou' | 'fim';
}
export interface Swap {
  /** Último quadro com 15° no lado antigo, passagem pelo zero e primeiro com 15° no novo. */
  from: number;
  zero: number;
  to: number;
  side: 1 | -1;
}

/** A gravação em colunas, com os números que as regras usam. Ângulos em graus. */
export class Series {
  readonly n: number;
  readonly time: Float32Array;
  readonly angle: Float32Array;
  readonly speed: Float32Array;
  /** Velocidade de giro (graus/s) e rumo da trajetória (rad). */
  readonly yaw: Float32Array;
  readonly course: Float32Array;
  readonly rpm: Float32Array;
  readonly gear: Float32Array;
  /** O que o jogador pediu. */
  readonly gas: Float32Array;
  readonly key: Float32Array;
  readonly hand: Float32Array;
  readonly clutch: Float32Array;
  /** O que chegou ao carro. */
  readonly throttle: Float32Array;
  readonly steer: Float32Array;
  /** Quanto as ajudas mexeram: fração do acelerador e ângulo do volante (graus). */
  readonly cut: Float32Array;
  readonly helped: Float32Array;
  /** Uso dos pneus em relação ao pico: 1 = limite. */
  readonly front: Float32Array;
  readonly rear: Float32Array;
  /** Diferença entre as rodas traseiras, em fração da mais rápida. */
  readonly apart: Float32Array;
  /** Maior compressão da suspensão (m). */
  readonly travel: Float32Array;
  /** Batidas até aqui, sem contar cones. */
  readonly hits: Float32Array;
  /** 1 enquanto o carro ainda não se recuperou de uma rodada: o que acontece aqui é consequência dela. */
  readonly lost: Uint8Array;
  /** Maior atrito medido em uma roda bem apoiada: força dividida pela carga. */
  grip = 0;
  /** Falhas na gravação: buraco no tempo ou número inválido. */
  broken = false;
  readonly drifts: Drift[] = [];
  readonly swaps: Swap[] = [];

  constructor(log: TelemetryLog) {
    const n = (this.n = log.length);
    const col = (): Float32Array => new Float32Array(n);
    this.time = col();
    this.angle = col();
    this.speed = col();
    this.yaw = col();
    this.course = col();
    this.rpm = col();
    this.gear = col();
    this.gas = col();
    this.key = col();
    this.hand = col();
    this.clutch = col();
    this.throttle = col();
    this.steer = col();
    this.cut = col();
    this.helped = col();
    this.front = col();
    this.rear = col();
    this.apart = col();
    this.travel = col();
    this.hits = col();
    this.lost = new Uint8Array(n);
    const f: TelemetryFrame = { car: createSnapshot(), raw: neutralControls(), assist: createAssistReport() };
    let hits = 0;
    let known = 0;
    for (let i = 0; i < n; i++) {
      log.read(i, f);
      const { car, raw, assist } = f;
      const [a, b, c, d] = car.wheels;
      if (i > 0 && (car.time - this.time[i - 1] > 2.5 / RATE || car.time < this.time[i - 1]))
        this.broken = true;
      if (!Number.isFinite(car.speed + car.driftAngle + car.position.y)) this.broken = true;
      this.time[i] = car.time;
      this.angle[i] = radToDeg(car.driftAngle);
      this.speed[i] = car.speed;
      this.yaw[i] = radToDeg(car.yawRate);
      this.course[i] = Math.atan2(car.velocity.x, car.velocity.z);
      this.rpm[i] = car.rpm;
      this.gear[i] = f.car.gear;
      this.gas[i] = raw.throttle;
      this.key[i] = raw.steer;
      this.hand[i] = raw.handbrake;
      this.clutch[i] = raw.clutch;
      this.throttle[i] = car.input.throttle;
      this.steer[i] = car.input.steer;
      this.cut[i] = assist.throttleCut;
      this.helped[i] = radToDeg(assist.steer);
      for (const w of car.wheels)
        if (w.contact && w.load > 2000) this.grip = Math.max(this.grip, Math.hypot(w.fx, w.fy) / w.load);
      this.front[i] = (a.peakUse + b.peakUse) / 2;
      this.rear[i] = (c.peakUse + d.peakUse) / 2;
      const fast = Math.max(Math.abs(c.omega), Math.abs(d.omega));
      this.apart[i] = fast > 5 ? Math.abs(c.omega - d.omega) / fast : 0;
      this.travel[i] = Math.max(a.travel, b.travel, c.travel, d.travel);
      if (i === 0) known = car.body.hits;
      if (car.body.hits !== known) {
        known = car.body.hits;
        if (!car.body.hitCone) hits++;
      }
      this.hits[i] = hits;
    }
    this.findDrifts();
    this.findSwaps();
  }

  mean(v: Float32Array, from: number, to: number): number {
    const a = Math.max(0, from);
    const b = Math.min(this.n, to);
    let sum = 0;
    for (let i = a; i < b; i++) sum += v[i];
    return b > a ? sum / (b - a) : 0;
  }
  spread(v: Float32Array, from: number, to: number): number {
    const m = this.mean(v, from, to);
    let sum = 0;
    for (let i = from; i < to; i++) sum += (v[i] - m) ** 2;
    return to > from ? Math.sqrt(sum / (to - from)) : 0;
  }
  /** Maior sequência de quadros em que `ok` vale. Devolve tamanho e fim. */
  longest(from: number, to: number, ok: (i: number) => boolean): { length: number; end: number } {
    let run = 0;
    const best = { length: 0, end: from };
    for (let i = Math.max(0, from); i < Math.min(this.n, to); i++) {
      run = ok(i) ? run + 1 : 0;
      if (run > best.length) {
        best.length = run;
        best.end = i + 1;
      }
    }
    return best;
  }
  /** Quantas vezes o valor muda de sentido, ignorando idas e vindas menores que `least`. */
  reversals(v: Float32Array, from: number, to: number, least: number): number {
    let n = 0;
    let trend = 0;
    let peak = v[from];
    for (let i = from + 1; i < to; i++) {
      if (trend === 0 ? Math.abs(v[i] - peak) > least : (peak - v[i]) * trend > least) {
        const now = Math.sign(v[i] - peak);
        if (trend !== 0) n++;
        trend = now;
        peak = v[i];
      } else if (trend !== 0 && (v[i] - peak) * trend > 0) peak = v[i];
    }
    return n;
  }
  /** Houve batida entre os dois quadros? */
  hitBetween(from: number, to: number): boolean {
    const a = Math.max(0, from);
    return this.n > 0 && this.hits[Math.min(this.n - 1, to)] > this.hits[a];
  }

  private findDrifts(): void {
    let start = -1;
    let side: 1 | -1 = 1;
    const need = fr(0.3);
    let lost = false;
    let calm = 0;
    for (let i = 0; i < this.n; i++) {
      const a = this.angle[i];
      const abs = Math.abs(a);
      const now = a >= 0 ? 1 : -1;
      if (lost) {
        // Voltou a andar para a frente, sem escorregar, por 0,7 s
        calm = abs < 10 && this.speed[i] > 4 ? calm + 1 : 0;
        lost = calm < fr(0.7);
        this.lost[i] = lost ? 1 : 0;
        if (lost) continue;
      }
      if (start < 0) {
        if (abs >= 15 && abs < 90 && this.speed[i] > 10 / 3.6) {
          start = i;
          side = now;
        }
        continue;
      }
      let end: Drift['end'] | null = null;
      if (abs >= 90) end = 'rodou';
      else if (now !== side && abs > 2) end = 'trocou';
      else if (abs < 10 || this.speed[i] < 2) end = 'endireitou';
      else if (i === this.n - 1) end = 'fim';
      if (!end) continue;
      if (i - start >= need || end === 'rodou') this.drifts.push({ from: start, to: i, side, end });
      start = -1;
      lost = end === 'rodou';
      calm = 0;
    }
  }

  private findSwaps(): void {
    for (let k = 1; k < this.drifts.length; k++) {
      const a = this.drifts[k - 1];
      const b = this.drifts[k];
      if (a.side === b.side || a.end === 'rodou' || b.from - a.to > fr(3)) continue;
      let from = b.from;
      while (from > a.from && this.angle[from] * a.side < 15) from--;
      let zero = from;
      while (zero < b.from && this.angle[zero] * a.side > 0) zero++;
      a.end = 'trocou';
      this.swaps.push({ from, zero, to: b.from, side: b.side });
    }
  }
}
