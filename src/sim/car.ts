import type RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  clamp,
  CV_TO_W,
  degToRad,
  GRAVITY,
  neutralInput,
  radsToRpm,
  rpmToRads,
  type CarSnapshot,
  type DriverInput,
  type Pose,
  type SetupParams,
  type Weather,
} from '../contracts';
import {
  boostTarget,
  CAR,
  cgHeight,
  DT,
  gearRatio,
  rideOffset,
  SUBSTEPS,
  TURBOS,
  type TurboSpec,
} from './spec';
import {
  buildTire,
  camberLatFactor,
  camberLongFactor,
  loadFactor,
  tireForce,
  type TireForce,
  type TireSpec,
} from './tire';

type R = typeof RAPIER;
/** Grupos de colisão: chão e muros (bit 0), carro (bit 1), objetos soltos (bit 2). O raio da roda só vê o bit 0. */
export const GROUP_WORLD = 0x0001ffff;
export const GROUP_CAR = 0x0002ffff;
export const GROUP_PROP = 0x0004ffff;
const RAY_GROUPS = 0x00020001;

interface Corner {
  x: number;
  z: number;
  side: 1 | -1;
  front: boolean;
  springRate: number;
  bumpDamp: number;
  reboundDamp: number;
  arb: number;
  staticComp: number;
  rollCenter: number;
  /** Quanto a convergência gira esta roda (rad, positivo para a esquerda). */
  toe: number;
  tire: TireSpec;
  // estado
  omega: number;
  spin: number;
  steer: number;
  comp: number;
  ux: number;
  uy: number;
  fx: number;
  fy: number;
  load: number;
  contact: boolean;
  // por passo
  vx: number;
  vy: number;
  limitX: number;
  limitY: number;
  /** Frente da roda e normal do piso, no mundo. */
  dirX: number;
  dirY: number;
  dirZ: number;
  nx: number;
  ny: number;
  nz: number;
  px: number;
  py: number;
  pz: number;
  sumX: number;
  sumY: number;
  camber: number;
  camberFactor: number;
  tf: TireForce;
}

/** Carro completo: Rapier integra o chassi; pneu, suspensão e transmissão são próprios. */
export class Car {
  readonly body: RAPIER.RigidBody;
  readonly shell: RAPIER.Collider;
  private readonly corners: Corner[] = [];
  private readonly ray: RAPIER.Ray;
  private p = { x: 0, y: 0, z: 0 };
  private q = { x: 0, y: 0, z: 0, w: 1 };
  private lv = { x: 0, y: 0, z: 0 };
  private av = { x: 0, y: 0, z: 0 };
  private force = { x: 0, y: 0, z: 0 };
  private point = { x: 0, y: 0, z: 0 };
  private engine = rpmToRads(CAR.idleRpm);
  private gear = 1;
  private shiftTimer = 0;
  private limiter = false;
  private readonly turbo: TurboSpec;
  /** Quanto o turbo está cheio (0 a 1). */
  private boost = 0;
  private wheelPower = 0;
  private stepCount = 0;
  private readonly peakTorque: number;
  /** Altura do CG parado e curso até o batente, conforme a altura livre (m). */
  private readonly cg: number;
  private readonly bumpTravel: number;
  private readonly last: DriverInput = neutralInput();

  constructor(
    rapier: R,
    private readonly world: RAPIER.World,
    readonly setup: SetupParams,
    pose: Pose,
    weather: Weather = 'seco',
  ) {
    const m = setup.massKg;
    this.turbo = TURBOS[setup.turbo];
    this.cg = cgHeight(setup);
    this.bumpTravel = CAR.bumpTravel + rideOffset(setup);
    const desc = rapier.RigidBodyDesc.dynamic()
      .setCanSleep(false)
      .setAdditionalMassProperties(
        m,
        { x: 0, y: 0, z: 0 },
        { x: m * CAR.pitchGyration ** 2, y: m * CAR.yawGyration ** 2, z: m * CAR.rollGyration ** 2 },
        { x: 0, y: 0, z: 0, w: 1 },
      );
    this.body = world.createRigidBody(desc);
    const h = CAR.halfExtents;
    this.shell = world.createCollider(
      rapier.ColliderDesc.cuboid(h.x, h.y, h.z)
        .setTranslation(0, 0.08, (0.5 - setup.frontWeight) * CAR.wheelbase)
        .setDensity(0)
        .setFriction(0.25)
        .setRestitution(0.1)
        .setCollisionGroups(GROUP_CAR),
      this.body,
    );
    this.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    const omegaPeak = rpmToRads(CAR.powerPeakRpm);
    this.peakTorque = (setup.powerCv * CV_TO_W) / omegaPeak / torqueShape(1);

    const zf = CAR.wheelbase * (1 - setup.frontWeight);
    const zr = -CAR.wheelbase * setup.frontWeight;
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const mr = front ? CAR.motionRatioFront : CAR.motionRatioRear;
      const cornerMass = (m * (front ? setup.frontWeight : 1 - setup.frontWeight)) / 2;
      const rate = (front ? setup.springFront : setup.springRear) * 1000 * mr * mr;
      const crit = 2 * Math.sqrt(rate * cornerMass);
      const side = i % 2 === 0 ? 1 : -1;
      const arbDeg = front ? setup.arbFront : setup.arbRear;
      this.corners.push({
        x: (side * CAR.track) / 2,
        z: front ? zf : zr,
        side,
        front,
        springRate: rate,
        bumpDamp: crit * setup.bumpZeta,
        reboundDamp: crit * setup.reboundZeta,
        arb: (arbDeg * 180) / Math.PI / (CAR.track * CAR.track),
        staticComp: (cornerMass * GRAVITY) / rate,
        rollCenter: front ? CAR.rollCenterFront : CAR.rollCenterRear,
        toe: -side * degToRad(front ? setup.toeFrontDeg : setup.toeRearDeg),
        tire: buildTire(
          front ? setup.compoundFront : setup.compoundRear,
          weather,
          front ? setup.pressureFront : setup.pressureRear,
        ),
        omega: 0,
        spin: 0,
        steer: 0,
        comp: 0,
        ux: 0,
        uy: 0,
        fx: 0,
        fy: 0,
        load: cornerMass * GRAVITY,
        contact: true,
        vx: 0,
        vy: 0,
        limitX: 0,
        limitY: 0,
        dirX: 0,
        dirY: 0,
        dirZ: 1,
        nx: 0,
        ny: 1,
        nz: 0,
        px: 0,
        py: 0,
        pz: 0,
        sumX: 0,
        sumY: 0,
        camber: 0,
        camberFactor: 1,
        tf: { fx: 0, fy: 0, rho: 0, use: 0 },
      });
    }
    this.place(pose, 0);
  }

  /** Coloca o carro no chão, reto, com a velocidade pedida para a frente. */
  place(pose: Pose, speed: number, gear = 1): void {
    this.body.setTranslation({ x: pose.x, y: this.cg, z: pose.z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(pose.heading / 2), z: 0, w: Math.cos(pose.heading / 2) }, true);
    this.body.setLinvel({ x: Math.sin(pose.heading) * speed, y: 0, z: Math.cos(pose.heading) * speed }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const c of this.corners) {
      c.omega = speed / CAR.wheelRadius;
      c.ux = c.uy = c.fx = c.fy = c.steer = 0;
      c.comp = c.staticComp;
    }
    this.gear = gear;
    this.shiftTimer = 0;
    this.boost = 0;
    this.engine = Math.max(rpmToRads(CAR.idleRpm), (speed / CAR.wheelRadius) * this.ratio());
  }

  private ratio(): number {
    return (this.gear < 0 ? -CAR.reverse : gearRatio(this.setup, this.gear)) * this.setup.finalDrive;
  }

  /** O escape empurra a turbina: com pouco giro ela enche mais devagar. Soltar o pedal esvazia. */
  private spool(throttle: number): void {
    const t = this.turbo;
    const rpm = radsToRpm(this.engine);
    const target = boostTarget(t, rpm, throttle);
    const tau = target > this.boost ? t.fill * clamp(t.full / rpm, 0.6, 2) : t.drain;
    this.boost += (target - this.boost) * (1 - Math.exp(-DT / tau));
  }

  private engineTorque(throttle: number): number {
    const rpm = radsToRpm(this.engine);
    this.limiter = rpm > CAR.limiterRpm || (this.limiter && rpm > CAR.limiterRpm - 150);
    const drag = 18 + 0.035 * this.engine;
    if (this.limiter) return -2 * drag;
    const idle = rpm < CAR.idleRpm + 50 ? (CAR.idleRpm + 50 - rpm) * 0.5 : 0;
    const { turbo } = this;
    const filled = turbo.base + (1 - turbo.base) * this.boost;
    return (
      this.peakTorque * filled * torqueShape(rpm / CAR.powerPeakRpm) * throttle - drag * (1 - throttle) + idle
    );
  }

  /** Aplica as forças de um passo de 1/240 s. Quem chama avança o mundo em seguida. */
  step(input: DriverInput): void {
    const { body, corners } = this;
    Object.assign(this.last, input);
    if (input.gear !== this.gear && input.gear !== 0) {
      this.gear = input.gear;
      this.shiftTimer = CAR.shiftTime;
    }
    body.resetForces(true);
    body.resetTorques(true); // addForceAtPoint acumula força E torque
    const p = body.translation(this.p) as typeof this.p;
    const q = body.rotation(this.q) as typeof this.q;
    const lv = body.linvel(this.lv) as typeof this.lv;
    const av = body.angvel(this.av) as typeof this.av;
    // Colunas da rotação: X esquerda, Y cima, Z frente
    const Xx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const Xy = 2 * (q.x * q.y + q.w * q.z);
    const Xz = 2 * (q.x * q.z - q.w * q.y);
    const Yx = 2 * (q.x * q.y - q.w * q.z);
    const Yy = 1 - 2 * (q.x * q.x + q.z * q.z);
    const Yz = 2 * (q.y * q.z + q.w * q.x);
    const Zx = 2 * (q.x * q.z + q.w * q.y);
    const Zy = 2 * (q.y * q.z - q.w * q.x);
    const Zz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const steer = clamp(input.steer, -1, 1) * degToRad(this.setup.steerLockDeg);
    // Topo da carroceria inclinado para a esquerda
    const rollLean = -Math.asin(clamp(Xy, -1, 1));
    const reach = CAR.mountHeight + this.cg;

    for (const c of corners) {
      c.steer = c.toe + (c.front ? this.wheelSteer(steer, c.side) : 0);
      const tx = p.x + Xx * c.x + Zx * c.z + Yx * CAR.mountHeight;
      const ty = p.y + Xy * c.x + Zy * c.z + Yy * CAR.mountHeight;
      const tz = p.z + Xz * c.x + Zz * c.z + Yz * CAR.mountHeight;
      const o = this.ray.origin;
      const d = this.ray.dir;
      o.x = tx;
      o.y = ty;
      o.z = tz;
      d.x = -Yx;
      d.y = -Yy;
      d.z = -Yz;
      const max = reach + c.staticComp;
      const hit = this.world.castRayAndGetNormal(this.ray, max, true, undefined, RAY_GROUPS);
      const len = hit ? hit.timeOfImpact : max;
      const comp = max - len;
      const rate = (comp - c.comp) / DT;
      c.comp = comp;
      c.contact = hit !== null;
      c.px = tx - Yx * len;
      c.py = ty - Yy * len;
      c.pz = tz - Yz * len;
      const damper = rate > 0 ? c.bumpDamp : c.reboundDamp;
      const travel = comp - c.staticComp;
      const bump = travel > this.bumpTravel ? (travel - this.bumpTravel) * CAR.bumpStiffness : 0;
      c.load = c.contact ? c.springRate * comp + damper * rate + bump : 0;
      if (hit) {
        c.nx = hit.normal.x;
        c.ny = hit.normal.y;
        c.nz = hit.normal.z;
      }
      // Velocidade do ponto de contato, projetada no plano do piso
      const rx = c.px - p.x;
      const ry = c.py - p.y;
      const rz = c.pz - p.z;
      const wx = lv.x + av.y * rz - av.z * ry;
      const wy = lv.y + av.z * rx - av.x * rz;
      const wz = lv.z + av.x * ry - av.y * rx;
      const cs = Math.cos(c.steer);
      const sn = Math.sin(c.steer);
      let hx = Zx * cs + Xx * sn;
      let hy = Zy * cs + Xy * sn;
      let hz = Zz * cs + Xz * sn;
      const dot = hx * c.nx + hy * c.ny + hz * c.nz;
      hx -= dot * c.nx;
      hy -= dot * c.ny;
      hz -= dot * c.nz;
      const hn = Math.hypot(hx, hy, hz) || 1;
      c.dirX = hx / hn;
      c.dirY = hy / hn;
      c.dirZ = hz / hn;
      c.vx = wx * c.dirX + wy * c.dirY + wz * c.dirZ;
      // Esquerda da roda = normal × frente
      c.vy =
        wx * (c.ny * c.dirZ - c.nz * c.dirY) +
        wy * (c.nz * c.dirX - c.nx * c.dirZ) +
        wz * (c.nx * c.dirY - c.ny * c.dirX);
      c.sumX = c.sumY = 0;
    }
    for (let i = 0; i < 4; i++) {
      const c = corners[i];
      const o = corners[i ^ 1];
      if (!c.contact) {
        c.load = 0;
        c.limitX = c.limitY = 0;
        continue;
      }
      // Barra + parcela geométrica (força lateral do eixo no centro de rolagem, do passo anterior)
      const axleFy = c.fy + o.fy;
      const geo = (-c.side * axleFy * c.rollCenter) / CAR.track;
      c.load = Math.max(0, c.load + c.arb * (c.comp - c.staticComp - o.comp + o.staticComp) + geo);
      const s = this.setup;
      const staticCamber = degToRad(c.front ? s.camberFrontDeg : s.camberRearDeg);
      const kpi = c.front ? CAR.kpi * (1 - Math.cos(c.steer)) : 0;
      const caster = c.front ? degToRad(s.casterDeg) * Math.sin(c.steer) : 0;
      // Inclinação do topo da roda para a esquerda, em relação ao solo
      const lean = c.side * (staticCamber + kpi) + caster + (1 - CAR.camberGain) * rollLean;
      const toward = lean * Math.tanh(-c.vy / 0.3);
      c.camber = lean * c.side;
      c.camberFactor = camberLatFactor(toward);
      const lf = loadFactor(c.load) * c.load;
      c.limitX = c.tire.long.mu * lf * camberLongFactor(lean);
      c.limitY = c.tire.lat.mu * lf * c.camberFactor;
    }

    this.drivetrain(input);

    const f = this.force;
    const at = this.point;
    for (const c of corners) {
      if (!c.contact) continue;
      const fx = c.sumX / SUBSTEPS;
      const fy = c.sumY / SUBSTEPS;
      f.x = c.dirX * fx + (c.ny * c.dirZ - c.nz * c.dirY) * fy + c.nx * c.load;
      f.y = c.dirY * fx + (c.nz * c.dirX - c.nx * c.dirZ) * fy + c.ny * c.load;
      f.z = c.dirZ * fx + (c.nx * c.dirY - c.ny * c.dirX) * fy + c.nz * c.load;
      at.x = c.px;
      at.y = c.py;
      at.z = c.pz;
      body.addForceAtPoint(f, at, true);
    }
    const drag = CAR.dragArea * Math.hypot(lv.x, lv.y, lv.z);
    f.x = -lv.x * drag;
    f.y = 0;
    f.z = -lv.z * drag;
    body.addForce(f, true);
    this.stepCount++;
  }

  /** Ângulo de cada roda dianteira: mistura entre paralelo (0) e Ackermann completo (1). */
  private wheelSteer(d: number, side: 1 | -1): number {
    if (Math.abs(d) < 1e-4) return d;
    const ideal = Math.atan(1 / (1 / Math.tan(d) - (side * CAR.track) / 2 / CAR.wheelbase));
    const full = Math.abs(ideal - d) > 1 ? d : ideal;
    return d + (full - d) * this.setup.ackermann;
  }

  /** Motor, embreagem, diferencial, freios e giro das rodas, com integração semi-implícita. */
  private drivetrain(input: DriverInput): void {
    const h = DT / SUBSTEPS;
    const r = CAR.wheelRadius;
    const ratio = this.ratio();
    const shifting = this.shiftTimer > 0;
    this.shiftTimer = Math.max(0, this.shiftTimer - DT);
    this.spool(shifting || this.limiter ? 0 : input.throttle);
    const rl = this.corners[2];
    const rr = this.corners[3];
    const s = this.setup;
    let power = 0;
    for (let n = 0; n < SUBSTEPS; n++) {
      for (const c of this.corners) this.tire(c, h);
      const il = inertia(rl, h);
      const ir = inertia(rr, h);
      rl.omega += (h * freeTorque(rl)) / il;
      rr.omega += (h * freeTorque(rr)) / ir;
      this.engine += (h * this.engineTorque(shifting ? 0 : input.throttle)) / CAR.engineInertia;
      // Embreagem: torque que igualaria as rotações, limitado pela capacidade
      const bite = clamp((radsToRpm(this.engine) - 1000) / 700, 0, 1);
      const cap = shifting ? 0 : CAR.clutchCapacity * (1 - input.clutch) * bite;
      const diffSpeed = this.engine - (ratio * (rl.omega + rr.omega)) / 2;
      const tc = clamp(
        diffSpeed / (h * (1 / CAR.engineInertia + (ratio * ratio * (1 / il + 1 / ir)) / 4)),
        -cap,
        cap,
      );
      this.engine = Math.max(40, this.engine - (h * tc) / CAR.engineInertia);
      const drive = tc * ratio;
      rl.omega += (h * drive) / 2 / il;
      rr.omega += (h * drive) / 2 / ir;
      // Diferencial: mesma ideia entre as duas rodas traseiras
      let lock = 8;
      if (s.diff === 'welded') lock = Infinity;
      else if (s.diff === 'lsd')
        lock = CAR.lsdPreload + 0.5 * (drive * rl.omega >= 0 ? CAR.lsdAccel : CAR.lsdDecel) * Math.abs(drive);
      const tl = clamp((rl.omega - rr.omega) / (h * (1 / il + 1 / ir)), -lock, lock);
      rl.omega -= (h * tl) / il;
      rr.omega += (h * tl) / ir;
      power += (drive * (rl.omega + rr.omega)) / 2;
      for (const c of this.corners) {
        const i = c.front ? inertia(c, h) : c === rl ? il : ir;
        if (c.front) c.omega += (h * freeTorque(c)) / i;
        const bias = c.front ? s.brakeBias : 1 - s.brakeBias;
        const brake =
          (input.brake * CAR.brakeTorque * bias) / 2 +
          (c.front ? 0 : (input.handbrake * s.handbrakeTorque) / 2);
        const dw = (h * (brake + CAR.rollingResistance * c.load * r)) / i;
        c.omega = Math.abs(c.omega) <= dw ? 0 : c.omega - Math.sign(c.omega) * dw;
        c.spin += c.omega * h;
        c.sumX += c.fx;
        c.sumY += c.fy;
      }
    }
    this.wheelPower = power / SUBSTEPS;
  }

  /** Atualiza a deflexão do pneu (estado) e a força. Funciona de parado a escorregando por completo. */
  private tire(c: Corner, h: number): void {
    if (!c.contact || c.load <= 0) {
      c.fx = c.fy = c.ux = c.uy = 0;
      c.tf.rho = c.tf.use = 0;
      return;
    }
    const surf = c.omega * CAR.wheelRadius;
    const vr = Math.max(Math.abs(c.vx), Math.abs(surf));
    const dvx = surf - c.vx;
    const dvy = -c.vy;
    c.ux = relax(c.ux, dvx, vr, CAR.relaxLong, h);
    c.uy = relax(c.uy, dvy, vr, CAR.relaxLat, h);
    let sx = c.ux / CAR.relaxLong;
    let sy = c.uy / CAR.relaxLat;
    const rho = Math.hypot(sx / c.tire.long.peakSlip, sy / c.tire.lat.peakSlip);
    if (rho > 12) {
      const k = 12 / rho;
      c.ux *= k;
      c.uy *= k;
      sx *= k;
      sy *= k;
    }
    tireForce(c.tire, sx, sy, c.limitX, c.limitY, c.tf);
    // Amortecimento extra perto de parado, para a deflexão não virar uma mola solta
    const low = clamp(1 - vr / 2, 0, 1);
    let fx = c.tf.fx + low * dvx * 1500;
    let fy = c.tf.fy + low * dvy * 1500;
    const use = Math.hypot(fx / c.limitX, fy / c.limitY);
    if (use > 1) {
      fx /= use;
      fy /= use;
    }
    c.fx = fx;
    c.fy = fy;
  }

  /** Copia o estado para `out`, sem alocar. */
  read(out: CarSnapshot): void {
    const b = this.body;
    b.translation(out.position);
    b.rotation(out.rotation);
    b.linvel(out.velocity);
    b.angvel(this.av);
    const q = out.rotation;
    const v = out.velocity;
    const fx = 2 * (q.x * q.z + q.w * q.y);
    const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const n = Math.hypot(fx, fz) || 1;
    const forward = (v.x * fx + v.z * fz) / n;
    const left = (v.x * fz - v.z * fx) / n;
    out.step = this.stepCount;
    out.time = this.stepCount * DT;
    out.heading = Math.atan2(fx, fz);
    out.yawRate = this.av.y;
    out.speed = Math.hypot(v.x, v.z);
    out.forwardSpeed = forward;
    out.driftAngle = out.speed > 1.5 && this.gear > 0 ? -Math.atan2(left, forward) : 0;
    out.rpm = radsToRpm(this.engine);
    out.gear = this.gear;
    out.limiter = this.limiter;
    out.boost = this.boost;
    out.wheelPower = this.wheelPower;
    Object.assign(out.input, this.last);
    for (let i = 0; i < 4; i++) {
      const c = this.corners[i];
      const w = out.wheels[i];
      const surf = c.omega * CAR.wheelRadius;
      w.omega = c.omega;
      w.spin = c.spin;
      w.steer = c.steer;
      w.travel = c.comp - c.staticComp;
      w.camber = c.camber;
      w.camberFactor = c.camberFactor;
      w.load = c.load;
      w.slipAngle = Math.atan2(-c.vy, Math.max(0.5, Math.abs(c.vx)));
      w.slipRatio = (surf - c.vx) / Math.max(1, Math.abs(c.vx));
      w.slipSpeed = Math.hypot(surf - c.vx, c.vy);
      w.fx = c.fx;
      w.fy = c.fy;
      w.gripUse = c.limitY > 0 ? Math.min(1, Math.hypot(c.fx / c.limitX, c.fy / c.limitY)) : 0;
      w.peakUse = c.tf.rho;
      w.sliding = c.tf.rho > 1;
      w.contact = c.contact;
      w.point.x = c.px;
      w.point.y = c.py;
      w.point.z = c.pz;
    }
  }

  dispose(): void {
    this.world.removeRigidBody(this.body);
  }
}

/** Fração do torque máximo por rotação relativa ao pico de potência. */
function torqueShape(x: number): number {
  return clamp(0.55 + 1.05 * x - 0.62 * x * x, 0, 1);
}

/** Solução exata de du/dt = vs − |v|·u/L em um substep. */
function relax(u: number, vs: number, vr: number, length: number, h: number): number {
  const k = (vr * h) / length;
  if (k < 1e-4) return u + vs * h;
  const a = Math.exp(-k);
  return u * a + ((vs * length) / vr) * (1 - a);
}

/** Inércia aparente: soma a rigidez do pneu, o que torna o passo do giro estável (semi-implícito). */
function inertia(c: Corner, h: number): number {
  const k = Math.abs(c.ux) > 1e-6 ? Math.max(0, c.fx / c.ux) : 0;
  return CAR.wheelInertia + h * h * CAR.wheelRadius * CAR.wheelRadius * k;
}

function freeTorque(c: Corner): number {
  return -c.fx * CAR.wheelRadius;
}
