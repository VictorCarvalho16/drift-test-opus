import { clamp, radToDeg, type CarSnapshot, type TelemetryLog, type TrackDef } from '../contracts';
import { FRAME, SPIN_ANGLE, wrap } from './drift';
import { createFrame } from './recorder';
import { inZone, RouteLine, zonesOf } from './route';
import { angleFactor, flowBonus, grade, SCORE } from './score';

/**
 * Reconhece trocas de lado controladas, com os mesmos limites do Desafio: 20° de cada lado por 0,7 s e 15 m.
 * Reta longa, rodada e batida desfazem a sequência.
 */
export class TransitionMeter {
  /** Trocas seguidas na sequência atual. */
  count = 0;
  private proven = 0;
  private side = 0;
  private time = 0;
  private metres = 0;
  private rest = 0;
  private hits = -1;

  reset(): void {
    this.count = this.proven = this.side = this.time = this.metres = this.rest = 0;
    this.hits = -1;
  }

  /** Um quadro de telemetria. Verdadeiro só no quadro em que uma troca é comprovada. */
  step(car: CarSnapshot): boolean {
    const deg = radToDeg(car.driftAngle);
    const hit = this.hits >= 0 && car.body.hits !== this.hits && !car.body.hitCone;
    this.hits = car.body.hits;
    if (hit || Math.abs(deg) > SPIN_ANGLE) {
      this.count = this.proven = this.side = this.time = this.metres = 0;
      return false;
    }
    const drifting = Math.abs(deg) >= SCORE.swap.angle && car.speed > SCORE.end.speed;
    this.rest = Math.abs(deg) >= SCORE.end.angle && car.speed > SCORE.end.speed ? 0 : this.rest + FRAME;
    if (this.rest > SCORE.combo.wait) this.count = this.proven = 0;
    const side = Math.sign(deg);
    if (!drifting || side !== this.side) this.time = this.metres = 0;
    this.side = side;
    if (!drifting) return false;
    this.time += FRAME;
    this.metres += car.speed * FRAME;
    if (this.time < SCORE.swap.seconds || this.metres < SCORE.swap.metres || this.proven === side)
      return false;
    const swapped = this.proven !== 0;
    this.proven = side;
    if (swapped) this.count++;
    return swapped;
  }
}

/** Instantes (s desde o começo da gravação) em que uma troca de lado foi comprovada. */
export function transitionsOf(log: TelemetryLog): number[] {
  const meter = new TransitionMeter();
  const f = createFrame();
  const out: number[] = [];
  for (let i = 0; i < log.length; i++) {
    log.read(i, f);
    if (meter.step(f.car)) out.push(i * FRAME);
  }
  return out;
}

export interface CornerGrade {
  name: string;
  /** Entrada na curva, em segundos desde o começo da gravação. */
  time: number;
  grade: number;
  /** Cada parte, de 0 a 1. */
  line: number;
  angle: number;
  flow: number;
  speed: number;
}

/** Nota de cada curva percorrida inteira, com os mesmos pesos da nota do Desafio. */
export function cornerGrades(log: TelemetryLog, track: TrackDef): CornerGrade[] {
  if (!track.route || !track.corners) return [];
  const route = new RouteLine(track.route);
  const zones = zonesOf(track.corners);
  const f = createFrame();
  const out: CornerGrade[] = [];
  let at = -1;
  let enteredAtStart = false;
  let time = 0;
  let metres = 0;
  let line = 0;
  let angle = 0;
  let speed = 0;
  let jerks = 0;
  let jerk = 0;
  let zoned = 0;
  let last = 0;
  for (let i = 0; i < log.length; i++) {
    log.read(i, f);
    const { car } = f;
    if (i === 0) route.locate(car.position.x, car.position.z);
    else route.follow(car.position.x, car.position.z);
    const deg = radToDeg(car.driftAngle);
    const rate = (deg - last) / FRAME;
    last = deg;
    const now = track.corners.findIndex((c) => route.s >= c.from && route.s <= c.to);
    if (now !== at) {
      const done = track.corners[at];
      // Só conta a curva vista do começo ao fim
      if (done && !enteredAtStart && route.s > done.to && metres > (done.to - done.from) * 0.8) {
        const zone = zones[at];
        const inner = zoned >= (zone.to - zone.from) / 2;
        const parts = {
          line: inner ? 1 : line / metres,
          angle: angle / metres,
          flow: flowBonus(jerks) / SCORE.flow.bonus,
          speed: speed / metres,
        };
        out.push({
          name: done.name,
          time,
          grade: Math.round(grade(parts.line, parts.angle, parts.flow, parts.speed)),
          ...parts,
        });
      }
      at = now;
      enteredAtStart = i === 0;
      time = i * FRAME;
      metres = line = angle = speed = jerks = jerk = zoned = 0;
    }
    if (at < 0 || car.forwardSpeed <= 0) continue;
    const ds = car.speed * FRAME;
    metres += ds;
    // Fora de drift o metro vale zero em ângulo; na linha, vale a faixa central ou a de dentro
    line += Math.abs(route.offset) <= route.width * SCORE.band ? ds : ds * SCORE.line.off;
    angle += angleFactor(deg) * ds;
    speed += Math.min(1, car.speed / SCORE.speed) * ds;
    if (inZone(zones[at], route.s, route.offset, route.width) && Math.abs(deg) > SCORE.end.angle) zoned += ds;
    if (Math.abs(rate) > SCORE.flow.rate && Math.abs(deg) > SCORE.end.angle) {
      const dir = Math.sign(rate);
      if (jerk !== 0 && dir !== jerk) jerks++;
      jerk = dir;
    }
  }
  return out;
}

/** Quanto a pista vira logo à frente (rad, positivo para a esquerda). Zero fora do sentido da volta. */
export function curveAhead(route: RouteLine, x: number, z: number, heading: number, speed: number): number {
  route.follow(x, z);
  const here = route.pose(route.s).heading;
  if (Math.cos(heading - here) < 0.2 || Math.abs(route.offset) > route.width) return 0;
  const ahead = route.pose(route.s + 12 + clamp(speed, 0, 30) * 0.6).heading;
  return wrap(ahead - here);
}
