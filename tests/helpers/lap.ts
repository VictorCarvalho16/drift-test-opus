import {
  ASSIST_PRESETS,
  BASE_SETUP,
  clamp,
  radToDeg,
  neutralControls,
  type CarSnapshot,
  type DemoDriver,
  type RawControls,
} from '../../src/contracts';
import { createMode, RouteLine } from '../../src/modes';
import { RING } from '../../src/modes/lessons/circle';
import { Pilot } from '../../src/modes/lessons/pilot';
import { linkedCorners } from '../../src/modes/route';
import { FAROL } from '../../src/world/farol';

/** Dirige pelo eixo do circuito sem derrapar, até `until` metros andados. */
export class GripDriver implements DemoDriver {
  readonly route = new RouteLine(FAROL.route!);
  travelled = 0;
  private started = false;
  constructor(
    private readonly until: number,
    private readonly top = 17,
    /** Aceleração lateral usada para escolher a velocidade (m/s²). */
    private readonly grip = 5,
  ) {}
  control(car: CarSnapshot, out: RawControls): boolean {
    const { route } = this;
    Object.assign(out, neutralControls());
    const before = route.s;
    if (this.started) route.follow(car.position.x, car.position.z);
    else route.locate(car.position.x, car.position.z);
    if (this.started) this.travelled += route.delta(before, route.s);
    this.started = true;
    // Mira um ponto do eixo à frente
    const look = Math.max(7, car.speed * 0.6);
    const p = route.pose(route.s + look);
    const course = car.speed > 2 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
    const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    const off = wrap(Math.atan2(p.x - car.position.x, p.z - car.position.z) - course);
    out.steer = clamp((2 * off * car.speed) / look - car.yawRate, -0.5, 0.5) * 1.6;
    // A curva mais fechada dentro da distância de frenagem manda na velocidade
    let v = this.top;
    for (let d = 0; d < 40; d += 5) {
      const turn = Math.abs(wrap(route.pose(route.s + d + 5).heading - route.pose(route.s + d).heading)) / 5;
      v = Math.min(v, Math.sqrt(this.grip / Math.max(turn, 1e-3) + 2 * 4 * d));
    }
    out.throttle = car.speed < v ? 0.7 : 0;
    out.brake = car.speed > v + 1 ? 0.5 : 0;
    return this.travelled < this.until;
  }
}

/**
 * Escorregadas curtas, iguais em qualquer ajuste: em cada curva ligada, um puxão do freio de mão e acelerador
 * cheio até a traseira passar de 28°. Fora disso, dirige como o `GripDriver`.
 */
export class SlideDriver extends GripDriver {
  private readonly corners = linkedCorners(FAROL)!.corners.map((i) => FAROL.corners![i]);
  constructor(
    until: number,
    private readonly before = 4,
    private readonly tug = 7,
    top = 15,
    grip = 5,
  ) {
    super(until, top, grip);
  }
  override control(car: CarSnapshot, out: RawControls): boolean {
    const more = super.control(car, out);
    const { s } = this.route;
    const c = this.corners.find((x) => s > x.from - this.before && s < x.to - 6);
    if (!c) return more;
    const side = c.side === 'esquerda' ? 1 : -1;
    const angle = radToDeg(car.driftAngle) * side;
    out.brake = 0;
    if (s < c.from - this.before + this.tug) {
      out.handbrake = angle < 28 ? 1 : 0;
      out.throttle = 0;
      out.steer = side;
    } else out.throttle = angle < 28 ? 1 : 0.2;
    return more;
  }
}

/** Volta de referência: as quatro curvas ligadas em drift, com o piloto da lição 7, e o resto na aderência. */
export class LapDriver implements DemoDriver {
  private readonly mode = createMode('escola', {
    track: FAROL,
    lesson: 7,
    context: () => ({ setup: BASE_SETUP, assists: ASSIST_PRESETS.iniciante, weather: 'seco' }),
  });
  readonly spawn = this.mode.view.lesson.def.spawn;
  private readonly demo = this.mode.demo!;
  private readonly route = new RouteLine(FAROL.route!);
  private linked = true;
  readonly rest: GripDriver;
  /** `until`: metros a andar depois das curvas ligadas; `leave`: onde deixa o drift (m no eixo). */
  constructor(
    until: number,
    private readonly leave = 367,
    top?: number,
    grip?: number,
  ) {
    this.rest = new GripDriver(until, top, grip);
  }
  control(car: CarSnapshot, out: RawControls): boolean {
    if (this.linked) {
      this.route.locate(car.position.x, car.position.z);
      this.linked = this.demo.control(car, out) && this.route.s < this.leave;
    }
    return this.linked || this.rest.control(car, out);
  }
}

/** Volta no círculo do pátio no ritmo do molhado: uns 33 km/h em vez de 45. */
export class WetCircle extends Pilot {
  constructor(
    private readonly radius = 15.5,
    private readonly speed = 9.1,
    private readonly target = 35.5,
    private readonly entry = 10,
  ) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    const { radius, speed, target: angle } = this;
    if (this.phase === 0) {
      this.pace(car, this.entry);
      this.aimAt(car, RING.x - radius, RING.z);
      if (car.position.z > RING.z - 6.5) this.go(1);
    } else if (this.phase === 1) {
      this.pull(1);
      if (this.angle > 21) this.go(2);
    } else {
      this.orbit(car, RING.x, RING.z, 1, { radius, look: 0.8, angle, least: 18, gain: 2, speed, ease: 0.25 });
      if (this.angle < 8 && this.inPhase > 0.5 && car.speed > 7) this.go(1);
    }
    return this.clock < 60;
  }
}
