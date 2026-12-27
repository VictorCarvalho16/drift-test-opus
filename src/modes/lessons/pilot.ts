import {
  clamp,
  neutralControls,
  radToDeg,
  type CarSnapshot,
  type DemoDriver,
  type RawControls,
} from '../../contracts';
import { wrap } from '../drift';

/** Tempo entre decisões (s): ritmo de quem aperta teclas. */
const BEAT = 0.1;
/** Pontos livres do pátio, para onde a demonstração vai entre uma entrada e outra (m). */
const FAR = [
  [85, 60],
  [25, 65],
  [-25, 65],
  [-90, 60],
  [-95, 0],
  [-90, -60],
  [-25, -65],
  [25, -65],
  [85, -60],
  [95, 0],
] as const;

/** Folga até um cone (m). */
const PASS = 3.5;
/** O drift abre ou fecha um pouco a cada vez: a entrada tem de caber nestes tamanhos da trajetória medida. */
const SIZES = [0.85, 1, 1.15] as const;
/** Até onde a trajetória pode ir antes dos muros do pátio (m). */
const WALL = [113, 83] as const;

/** Por onde o carro passa depois de uma entrada: metros à frente e para o lado do drift. */
export type Path = readonly (readonly [number, number])[];

export interface Orbit {
  radius: number;
  /** Quanto antecipa o afastamento do centro (s). */
  look: number;
  /** Ângulo base, menor ângulo pedido (graus) e graus a mais por metro para fora. */
  angle: number;
  least: number;
  gain: number;
  /** Acima desta velocidade solta o acelerador (m/s); `ease` desconta por metro para fora. */
  speed: number;
  ease: number;
}

/**
 * Base das demonstrações: aperta e solta teclas 10 vezes por segundo, olhando só o estado do carro.
 * Só usa comandos que o toque também tem; a embreagem é a exceção e tem alternativa.
 */
export abstract class Pilot implements DemoDriver {
  protected readonly keys: RawControls = neutralControls();
  /** Cones da área, para a demonstração não escolher uma entrada que passe por cima deles. */
  cones: readonly { x: number; z: number }[] = [];
  /** Ângulo de drift com sinal (graus) e a variação dele (graus/s). */
  protected angle = 0;
  protected rate = 0;
  /** Tempo desde o começo e desde a última troca de fase (s). */
  protected clock = 0;
  protected inPhase = 0;
  protected phase = 0;
  private rested = 9;
  private goal = -1;
  private stuck = 0;
  private last = -1;
  private next = 0;
  private more = true;

  /** Escolhe as teclas para a próxima batida. Falso encerra a demonstração. */
  protected abstract decide(car: CarSnapshot): boolean;

  control(car: CarSnapshot, out: RawControls): boolean {
    if (this.last < 0 || car.time < this.last) this.next = car.time;
    else {
      this.clock += car.time - this.last;
      this.inPhase += car.time - this.last;
    }
    this.last = car.time;
    if (this.more && car.time >= this.next - 1e-6) {
      this.next = car.time + BEAT;
      const a = radToDeg(car.driftAngle);
      this.rate = (a - this.angle) / BEAT;
      this.angle = a;
      this.release();
      this.more = this.decide(car);
      if (!this.more) this.release();
    }
    out.throttle = this.keys.throttle;
    out.brake = this.keys.brake;
    out.steer = this.keys.steer;
    out.handbrake = this.keys.handbrake;
    out.clutch = this.keys.clutch;
    out.shift = 0;
    return this.more;
  }

  /** Adianta a próxima decisão, para agir no ponto certo e não na batida seguinte. */
  protected again(seconds: number): void {
    this.next = Math.min(this.next, this.last + Math.max(0.004, seconds));
  }
  protected go(phase: number): void {
    this.phase = phase;
    this.inPhase = 0;
  }
  private release(): void {
    const k = this.keys;
    k.throttle = k.brake = k.steer = k.handbrake = k.clutch = 0;
  }
  /** Entrada com freio de mão, desde o começo da fase: vira e puxa por 0,4 s, solta e acelera. */
  protected pull(side: number): void {
    this.keys.steer = side;
    this.keys.handbrake = this.inPhase < 0.45 ? 1 : 0;
    this.keys.throttle = this.inPhase < 0.45 ? 0 : 1;
  }
  /** Segura o drift para `side` perto do ângulo pedido (graus). */
  protected hold(side: number, target: number): void {
    const guess = (this.angle + this.rate * 0.25) * side;
    const now = this.angle * side;
    const pull = guess < target - 3 || now < target - 10;
    // A tecla contrária derruba o ângulo depressa: só um toque por vez
    const back = !pull && guess > target + 6 && this.rested >= 2;
    this.rested = back ? 0 : this.rested + 1;
    this.keys.steer = pull ? side : back ? -side : 0;
    this.keys.throttle = guess < target + 15 ? 1 : 0;
  }
  /** Drift em volta de um ponto. Mais ângulo fecha o raio; o acelerador só segura a velocidade. */
  protected orbit(car: CarSnapshot, x: number, z: number, side: number, o: Orbit): void {
    const dx = car.position.x - x;
    const dz = car.position.z - z;
    const r = Math.hypot(dx, dz);
    // Velocidade com que se afasta do centro: antecipa onde o carro vai estar
    const out = (car.velocity.x * dx + car.velocity.z * dz) / r;
    const miss = r + out * o.look - o.radius;
    this.hold(side, clamp(o.angle + miss * o.gain, o.least, 45));
    if (car.speed > o.speed - miss * o.ease && this.angle * side > 16) this.keys.throttle = 0;
  }
  /** Mantém a velocidade (m/s) com toques no acelerador e no freio. */
  protected pace(car: CarSnapshot, speed: number): void {
    this.keys.throttle = car.speed < speed ? 1 : 0;
    this.keys.brake = car.speed > speed + 2.5 ? 1 : 0;
  }
  /** Vira para o rumo pedido (rad). Devolve quanto falta (graus, com sinal). */
  protected aim(car: CarSnapshot, heading: number): number {
    const course = car.speed > 2 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
    const left = radToDeg(wrap(heading - course));
    const soon = left - radToDeg(car.yawRate) * 0.25;
    this.keys.steer = Math.abs(soon) > 3 ? Math.sign(soon) : 0;
    return left;
  }
  /**
   * Prepara a próxima entrada: endireita, vai para o lado mais livre do pátio e segura a velocidade.
   * Devolve o lado (+1 esquerda, -1 direita) em que há espaço para derrapar; 0 enquanto não dá.
   * `path` é por onde o carro vai passar depois da entrada.
   */
  protected prepare(car: CarSnapshot, speed: number, path: Path): number {
    if (Math.abs(this.angle) > 12) {
      if (Math.abs(this.angle) > 60) this.keys.brake = 1;
      return 0;
    }
    const { x, z } = car.position;
    const course = car.speed > 2 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
    const dx = Math.sin(course);
    const dz = Math.cos(course);
    if (this.inPhase < 0.5) this.goal = -1;
    if (this.goal < 0) {
      let best = Infinity;
      for (let i = 0; i < FAR.length; i++) {
        const gx = FAR[i][0] - x;
        const gz = FAR[i][1] - z;
        const far = Math.hypot(gx, gz);
        if (far < 40) continue;
        // Quanto anda até um ponto em que a entrada cabe, mais o que gasta para virar até lá
        const turn = 1 - (gx * dx + gz * dz) / far;
        let at = 10 + 25 * turn;
        while (at < far - 25 && !this.room(x, z, gx / far, gz / far, at, path)) at += 5;
        const cost = (at < far - 25 ? at : at + 200) + 90 * turn;
        if (cost < best) {
          best = cost;
          this.goal = i;
        }
      }
    }
    const [gx, gz] = FAR[this.goal];
    if (Math.hypot(gx - x, gz - z) < 25) this.goal = -1;
    const off = Math.abs(this.aim(car, this.around(x, z, Math.atan2(gx - x, gz - z))));
    // Muro perto: reduz para conseguir virar
    const close = Math.abs(x + dx * 22) > 114 || Math.abs(z + dz * 22) > 84;
    this.pace(car, close ? 6 : off > 25 ? Math.min(speed, 10) : speed);
    // Virar acelerando já soltaria a traseira: seria uma entrada fora de hora
    if (off > 12 && this.keys.steer !== 0 && car.speed > 6) this.keys.throttle = 0;
    // Encostado no muro: dá ré virando para o outro lado
    this.stuck =
      car.speed < 0.7 && this.clock > 3 ? this.stuck + BEAT : car.forwardSpeed < -0.5 ? this.stuck : 0;
    if (this.stuck > 1) {
      this.stuck = car.forwardSpeed < -4 ? 0 : this.stuck;
      this.keys.throttle = 0;
      this.keys.brake = 1;
      this.keys.steer *= -1;
    }
    if (off > 8 || Math.abs(car.speed - speed) > 0.8 || this.inPhase < 1) return 0;
    // Ainda corrigindo o rumo: a entrada sairia diferente a cada vez
    if (Math.abs(car.yawRate) > 0.08) return 0;
    return this.room(x, z, dx, dz, 0, path);
  }
  /** Lado em que a trajetória cabe, começando `ahead` metros à frente; 0 se em nenhum. Prefere o do meio do pátio. */
  private room(x: number, z: number, dx: number, dz: number, ahead: number, path: Path): number {
    const px = x + dx * ahead;
    const pz = z + dz * ahead;
    const side = dx * -pz + dz * px > 0 ? -1 : 1;
    const fits = (way: number): boolean => SIZES.every((k) => this.free(px, pz, dx * k, dz * k, way, path));
    return fits(side) ? side : fits(-side) ? -side : 0;
  }
  /** Desvia o rumo do primeiro cone que está no caminho reto até o destino. */
  private around(x: number, z: number, heading: number): number {
    const [s, c] = [Math.sin(heading), Math.cos(heading)];
    let near = 30;
    let turn = 0;
    for (const k of this.cones) {
      const ahead = (k.x - x) * s + (k.z - z) * c;
      const left = (k.x - x) * c - (k.z - z) * s;
      if (ahead < 2 || ahead > near || Math.abs(left) > PASS) continue;
      near = ahead;
      turn = Math.atan2(left - Math.sign(left || 1) * (PASS + 0.5), ahead);
    }
    return heading + turn;
  }
  /** A trajetória não passa perto de cone nem de muro. (dx, dz) é a frente do carro vezes o tamanho dela. */
  private free(x: number, z: number, dx: number, dz: number, side: number, path: Path): boolean {
    const wx = (p: readonly [number, number]): number => x + dx * p[0] + dz * p[1] * side;
    const wz = (p: readonly [number, number]): number => z + dz * p[0] - dx * p[1] * side;
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = [wx(path[i - 1]), wz(path[i - 1])];
      const [bx, bz] = [wx(path[i]) - ax, wz(path[i]) - az];
      if (Math.abs(ax + bx) > WALL[0] - PASS || Math.abs(az + bz) > WALL[1] - PASS) return false;
      for (const k of this.cones) {
        const t = clamp(((k.x - ax) * bx + (k.z - az) * bz) / (bx * bx + bz * bz), 0, 1);
        if (Math.hypot(ax + bx * t - k.x, az + bz * t - k.z) < PASS) return false;
      }
    }
    return true;
  }
  protected aimAt(car: CarSnapshot, x: number, z: number): number {
    return this.aim(car, Math.atan2(x - car.position.x, z - car.position.z));
  }
}
