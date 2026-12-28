import {
  createAssistReport,
  createSnapshot,
  neutralControls,
  PROP_STRIDE,
  REPLAY_SECONDS,
  TELEMETRY_RATE,
  type TelemetryFrame,
  type TelemetryLog,
} from '../contracts';

/** Números por quadro: carro 22, comando 6, batida 4, rodas 4 × 19, teclas 6 e ajudas 3. */
export const FRAME_FLOATS = 22 + 6 + 4 + 4 * 19 + 6 + 3;

export const createFrame = (): TelemetryFrame => ({
  car: createSnapshot(),
  raw: neutralControls(),
  assist: createAssistReport(),
});

// Por cone que se moveu desde a última amostra registrada: deslocamento no vetor e pose completa.
type Changes = (Float32Array | undefined)[];
function applyChanges(out: Float32Array, delta?: Float32Array): void {
  if (!delta) return;
  for (let i = 0; i < delta.length; i += PROP_STRIDE + 1) {
    for (let j = 0; j < PROP_STRIDE; j++) out[delta[i] + j] = delta[i + 1 + j];
  }
}

/** Quadros já guardados, do mais antigo ao mais novo. */
export class Tape implements TelemetryLog {
  readonly length: number;
  constructor(
    readonly data: Float32Array,
    readonly base?: Float32Array,
    readonly changes: Changes = [],
  ) {
    this.length = data.length / FRAME_FLOATS;
  }
  propsAt(index: number, out?: Float32Array, previous = -1): Float32Array | undefined {
    if (!this.base) return;
    const result = out ?? new Float32Array(this.base.length);
    if (!out || previous < 0 || previous > index) {
      result.set(this.base);
      previous = -1;
    }
    for (let i = previous + 1; i <= index; i++) applyChanges(result, this.changes[i]);
    return result;
  }
  read(index: number, out: TelemetryFrame): void {
    if (index < 0 || index >= this.length) throw new RangeError(`Quadro ${index} de ${this.length}`);
    unpack(this.data, index * FRAME_FLOATS, out);
  }
}

/** Gravador em anel: guarda os últimos `seconds` a TELEMETRY_RATE. As poses alteradas ficam em blocos imutáveis. */
export class Recorder implements TelemetryLog {
  private readonly data: Float32Array;
  private readonly capacity: number;
  private base: Float32Array | undefined;
  private changes: Changes = [];
  private lastProps: Float32Array | undefined;
  private head = 0;
  private count = 0;

  constructor(seconds = REPLAY_SECONDS) {
    this.capacity = Math.round(seconds * TELEMETRY_RATE);
    this.data = new Float32Array(this.capacity * FRAME_FLOATS);
  }
  get length(): number {
    return this.count;
  }
  /** Encheu: a partir daqui cada quadro novo apaga o mais antigo. */
  get full(): boolean {
    return this.count === this.capacity;
  }
  clear(): void {
    this.head = this.count = 0;
    this.base = this.lastProps = undefined;
    this.changes.length = 0;
  }
  push(frame: TelemetryFrame, props?: Float32Array): void {
    // Ao descartar o quadro mais antigo, avance a pose de referência do anel.
    if (this.full && this.base) applyChanges(this.base, this.changes[this.head]);
    this.changes[this.head] = props?.length ? this.recordProps(props) : undefined;
    pack(frame, this.data, this.head * FRAME_FLOATS);
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  }
  private recordProps(props: Float32Array): Float32Array | undefined {
    if (!this.base || !this.lastProps) {
      this.base = props.slice();
      this.lastProps = props.slice();
      return;
    }
    let moved: number[] | undefined;
    for (let i = 0; i < props.length; i += PROP_STRIDE) {
      for (let j = 0; j < PROP_STRIDE; j++) {
        // Despreza ruído abaixo de 2 mm ou 0,002 por componente do quatérnio.
        if (Math.abs(props[i + j] - this.lastProps[i + j]) < 0.002) continue;
        moved ??= [];
        moved.push(i);
        for (let k = 0; k < PROP_STRIDE; k++) moved.push((this.lastProps[i + k] = props[i + k]));
        break;
      }
    }
    return moved ? new Float32Array(moved) : undefined;
  }
  read(index: number, out: TelemetryFrame): void {
    if (index < 0 || index >= this.count) throw new RangeError(`Quadro ${index} de ${this.count}`);
    unpack(this.data, this.slot(index) * FRAME_FLOATS, out);
  }
  /** Cópia independente dos quadros de `from` a `to` (sem incluir `to`). */
  copy(from = 0, to = this.count): Tape {
    const a = Math.max(0, Math.min(from, this.count));
    const n = Math.max(0, Math.min(to, this.count) - a);
    const out = new Float32Array(n * FRAME_FLOATS);
    const start = this.slot(a);
    const first = Math.min(n, this.capacity - start);
    out.set(this.data.subarray(start * FRAME_FLOATS, (start + first) * FRAME_FLOATS));
    if (first < n) out.set(this.data.subarray(0, (n - first) * FRAME_FLOATS), first * FRAME_FLOATS);
    const base = this.base?.slice();
    if (base) for (let i = 0; i < a; i++) applyChanges(base, this.changes[this.slot(i)]);
    return new Tape(
      out,
      base,
      this.base ? Array.from({ length: n }, (_, i) => this.changes[this.slot(a + i)]) : [],
    );
  }
  private slot(index: number): number {
    return (this.head - this.count + index + this.capacity) % this.capacity;
  }
}

function pack(f: TelemetryFrame, d: Float32Array, o: number): void {
  const { car: c, raw, assist } = f;
  d[o++] = c.time;
  d[o++] = c.step;
  d[o++] = c.position.x;
  d[o++] = c.position.y;
  d[o++] = c.position.z;
  d[o++] = c.rotation.x;
  d[o++] = c.rotation.y;
  d[o++] = c.rotation.z;
  d[o++] = c.rotation.w;
  d[o++] = c.velocity.x;
  d[o++] = c.velocity.y;
  d[o++] = c.velocity.z;
  d[o++] = c.heading;
  d[o++] = c.yawRate;
  d[o++] = c.speed;
  d[o++] = c.forwardSpeed;
  d[o++] = c.driftAngle;
  d[o++] = c.rpm;
  d[o++] = c.gear;
  d[o++] = c.limiter ? 1 : 0;
  d[o++] = c.boost;
  d[o++] = c.wheelPower;
  d[o++] = c.input.throttle;
  d[o++] = c.input.brake;
  d[o++] = c.input.handbrake;
  d[o++] = c.input.clutch;
  d[o++] = c.input.steer;
  d[o++] = c.input.gear;
  d[o++] = c.body.hits;
  d[o++] = c.body.hitSpeed;
  d[o++] = c.body.hitCone ? 1 : 0;
  d[o++] = c.body.scrape;
  for (let i = 0; i < 4; i++) {
    const w = c.wheels[i];
    d[o++] = w.omega;
    d[o++] = w.spin;
    d[o++] = w.steer;
    d[o++] = w.travel;
    d[o++] = w.camber;
    d[o++] = w.camberFactor;
    d[o++] = w.load;
    d[o++] = w.slipAngle;
    d[o++] = w.slipRatio;
    d[o++] = w.slipSpeed;
    d[o++] = w.fx;
    d[o++] = w.fy;
    d[o++] = w.gripUse;
    d[o++] = w.peakUse;
    d[o++] = w.sliding ? 1 : 0;
    d[o++] = w.contact ? 1 : 0;
    d[o++] = w.point.x;
    d[o++] = w.point.y;
    d[o++] = w.point.z;
  }
  d[o++] = raw.throttle;
  d[o++] = raw.brake;
  d[o++] = raw.steer;
  d[o++] = raw.handbrake;
  d[o++] = raw.clutch;
  d[o++] = raw.shift;
  d[o++] = assist.steer;
  d[o++] = assist.throttleCut;
  d[o] = assist.brakeCut;
}

function unpack(d: Float32Array, o: number, f: TelemetryFrame): void {
  const { car: c, raw, assist } = f;
  c.time = d[o++];
  c.step = d[o++];
  c.position.x = d[o++];
  c.position.y = d[o++];
  c.position.z = d[o++];
  c.rotation.x = d[o++];
  c.rotation.y = d[o++];
  c.rotation.z = d[o++];
  c.rotation.w = d[o++];
  c.velocity.x = d[o++];
  c.velocity.y = d[o++];
  c.velocity.z = d[o++];
  c.heading = d[o++];
  c.yawRate = d[o++];
  c.speed = d[o++];
  c.forwardSpeed = d[o++];
  c.driftAngle = d[o++];
  c.rpm = d[o++];
  c.gear = d[o++];
  c.limiter = d[o++] === 1;
  c.boost = d[o++];
  c.wheelPower = d[o++];
  c.input.throttle = d[o++];
  c.input.brake = d[o++];
  c.input.handbrake = d[o++];
  c.input.clutch = d[o++];
  c.input.steer = d[o++];
  c.input.gear = d[o++];
  c.body.hits = d[o++];
  c.body.hitSpeed = d[o++];
  c.body.hitCone = d[o++] === 1;
  c.body.scrape = d[o++];
  for (let i = 0; i < 4; i++) {
    const w = c.wheels[i];
    w.omega = d[o++];
    w.spin = d[o++];
    w.steer = d[o++];
    w.travel = d[o++];
    w.camber = d[o++];
    w.camberFactor = d[o++];
    w.load = d[o++];
    w.slipAngle = d[o++];
    w.slipRatio = d[o++];
    w.slipSpeed = d[o++];
    w.fx = d[o++];
    w.fy = d[o++];
    w.gripUse = d[o++];
    w.peakUse = d[o++];
    w.sliding = d[o++] === 1;
    w.contact = d[o++] === 1;
    w.point.x = d[o++];
    w.point.y = d[o++];
    w.point.z = d[o++];
  }
  raw.throttle = d[o++];
  raw.brake = d[o++];
  raw.steer = d[o++];
  raw.handbrake = d[o++];
  raw.clutch = d[o++];
  raw.shift = d[o++];
  assist.steer = d[o++];
  assist.throttleCut = d[o++];
  assist.brakeCut = d[o];
}
