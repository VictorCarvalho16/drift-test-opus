import {
  createAssistReport,
  createSnapshot,
  neutralControls,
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

/** Quadros já guardados, do mais antigo ao mais novo. */
class Tape implements TelemetryLog {
  readonly length: number;
  constructor(private readonly data: Float32Array) {
    this.length = data.length / FRAME_FLOATS;
  }
  read(index: number, out: TelemetryFrame): void {
    if (index < 0 || index >= this.length) throw new RangeError(`Quadro ${index} de ${this.length}`);
    unpack(this.data, index * FRAME_FLOATS, out);
  }
}

/** Gravador em anel: guarda os últimos `seconds` a TELEMETRY_RATE. Só aloca ao ser criado e em `copy`. */
export class Recorder implements TelemetryLog {
  private readonly data: Float32Array;
  private readonly capacity: number;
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
  }
  push(frame: TelemetryFrame): void {
    pack(frame, this.data, this.head * FRAME_FLOATS);
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  }
  read(index: number, out: TelemetryFrame): void {
    if (index < 0 || index >= this.count) throw new RangeError(`Quadro ${index} de ${this.count}`);
    unpack(this.data, this.slot(index) * FRAME_FLOATS, out);
  }
  /** Cópia independente dos quadros de `from` a `to` (sem incluir `to`). */
  copy(from = 0, to = this.count): TelemetryLog {
    const a = Math.max(0, Math.min(from, this.count));
    const n = Math.max(0, Math.min(to, this.count) - a);
    const out = new Float32Array(n * FRAME_FLOATS);
    const start = this.slot(a);
    const first = Math.min(n, this.capacity - start);
    out.set(this.data.subarray(start * FRAME_FLOATS, (start + first) * FRAME_FLOATS));
    if (first < n) out.set(this.data.subarray(0, (n - first) * FRAME_FLOATS), first * FRAME_FLOATS);
    return new Tape(out);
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
