import { clamp, radToDeg, type CarSnapshot, type TrackDef } from '../../contracts';
import { wrap } from '../drift';
import { RouteLine } from '../route';
import { Pilot } from './pilot';

/** Como o piloto faz uma curva em drift. */
export interface Turn {
  side: 1 | -1;
  /** Posição no eixo em que começa a virar para esta curva (m). */
  at: number;
  /** Tempo de freio de mão no começo dela (s). */
  hand: number;
  /** Ângulo pedido quando a linha tem 20 m de raio, e graus a mais por 0,01 de curvatura (1/m). */
  angle: number;
  gain: number;
  /** Teto de velocidade em drift (m/s). */
  speed: number;
  /** Quanto pode passar dele antes de usar o freio de mão (m/s). */
  drag: number;
  /** Distância do eixo que busca, para o lado de dentro (m), e quanto olha à frente (s). */
  inner: number;
  look: number;
}

/** Liga curvas em drift pelo eixo de uma pista. Conhece o caminho, como quem já treinou nele. */
export class RoutePilot extends Pilot {
  private readonly route: RouteLine;
  private located = false;
  private turn = -1;
  private hand = 0;

  constructor(
    track: TrackDef,
    private readonly turns: readonly Turn[],
    /** Onde termina no eixo (m), tendo cumprido ou não. */
    private readonly end: number,
    private readonly over: () => boolean,
  ) {
    super();
    this.route = new RouteLine(track.route!);
  }
  /** Curvatura que leva o carro a `offset` m do eixo, `metres` à frente (1/m, positiva para a esquerda). */
  private bend(car: CarSnapshot, metres: number, offset: number): number {
    const p = this.route.pose(this.route.s + metres);
    const dx = p.x + Math.cos(p.heading) * offset - car.position.x;
    const dz = p.z - Math.sin(p.heading) * offset - car.position.z;
    const course = car.speed > 2 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
    return (2 * Math.sin(clamp(wrap(Math.atan2(dx, dz) - course), -1.5, 1.5))) / Math.hypot(dx, dz);
  }
  protected decide(car: CarSnapshot): boolean {
    // Bateu ou parou no caminho: encerra em vez de insistir
    if (this.over() || this.clock > 40 || (this.turn > 0 && car.speed < 2)) return false;
    const { route, keys, turns } = this;
    if (this.located) route.follow(car.position.x, car.position.z);
    else route.locate(car.position.x, car.position.z);
    this.located = true;
    if (this.turn >= 0 && route.delta(this.end, route.s) > 0) return false;

    const next = turns[this.turn + 1];
    const ahead = next ? route.delta(route.s, next.at) : Infinity;
    if (ahead <= 0 && ahead > -40) {
      this.turn++;
      this.hand = next.hand;
      this.go(1);
    } else if (ahead > 0 && ahead < car.speed * 0.1) this.again(ahead / car.speed);
    if (this.turn < 0) {
      keys.throttle = 1;
      const soon = radToDeg(this.bend(car, 14, 0) * Math.max(6, car.speed) - car.yawRate);
      keys.steer = Math.abs(soon) > 6 ? Math.sign(soon) : 0;
      return true;
    }
    const t = turns[this.turn];
    const now = this.angle * t.side;
    if (this.phase === 1) {
      // Vira para o lado da curva, com ou sem freio de mão, até a traseira sair
      keys.steer = t.side;
      keys.handbrake = this.inPhase < this.hand - 0.01 ? 1 : 0;
      keys.throttle = keys.handbrake || car.speed > t.speed + 2 ? 0 : 1;
      if (now > 18 || this.inPhase > 2.5) this.go(2);
      return true;
    }
    const want = this.bend(car, Math.max(8, car.speed * t.look), t.inner * t.side) * t.side;
    this.hold(t.side, clamp(t.angle + (want - 0.05) * 100 * t.gain, 18, 45));
    // Em drift, a velocidade decide o raio: alivia aos toques, sem deixar o ângulo cair
    const falling = this.rate * t.side < -25;
    keys.throttle = now > 46 || (car.speed > t.speed && now > 20 && !falling) ? 0 : 1;
    if (car.speed > t.speed + t.drag && now > 8 && now < 28) {
      keys.throttle = 0;
      keys.handbrake = 1;
    }
    // Perdeu o drift no meio da curva: puxa de novo
    if (now < 8 && this.inPhase > 0.5 && car.speed > 9) {
      this.hand = 0.45;
      this.go(1);
    }
    return true;
  }
}
