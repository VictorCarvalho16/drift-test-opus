import { clamp, type CarSnapshot, type WheelState } from '../contracts';

/** Força de cada motor do controle, de 0 a 1. */
export interface Shake {
  /** Motor pesado: batida, raspão e frente escorregando. */
  strong: number;
  /** Motor leve: traseira escorregando. */
  weak: number;
  /** Motores dentro dos gatilhos, só em alguns controles de Xbox. */
  left: number;
  right: number;
}
/** O que cada controle informa sobre a própria vibração. */
interface Actuator {
  effects?: readonly string[];
  playEffect(type: string, p: Record<string, number>): Promise<unknown>;
  reset(): Promise<unknown>;
}

/** Intervalo entre comandos e quanto cada um dura (ms). Dura mais que o intervalo para não falhar. */
const EVERY = 80;
const LASTS = 170;
/** Tempo que uma batida leva para sumir (ms). */
const FADE = 320;

const slide = (w: WheelState): number =>
  clamp((w.peakUse - 1) / 1.5, 0, 1) * clamp(w.slipSpeed / 7, 0, 1) * clamp(w.load / 4000, 0, 1);

/** Vibração contínua, tirada da física. `brakeCut` é quanto o ABS alivia agora. */
export function shakeOf(s: CarSnapshot, brakeCut: number, out: Shake): void {
  const [a, b, c, d] = s.wheels;
  const front = Math.max(slide(a), slide(b));
  const rear = Math.max(slide(c), slide(d));
  // Rodas de trás girando mais que o carro anda: patinar com o acelerador
  const spin = s.input.throttle > 0.05 ? clamp((Math.max(c.slipRatio, d.slipRatio) - 0.15) / 0.8, 0, 1) : 0;
  out.weak = 0.5 * rear;
  out.strong = 0.25 * front + 0.4 * clamp(s.body.scrape / 14, 0, 1);
  out.right = 0.5 * spin;
  out.left = 0.6 * clamp(brakeCut * 2, 0, 1);
}

/** Faz o controle vibrar. Não conhece a simulação: recebe o estado do carro. */
export class Rumble {
  /** De 0 (desligada) a 1. */
  strength = 0.7;
  private readonly now: Shake = { strong: 0, weak: 0, left: 0, right: 0 };
  private next = 0;
  private hits = 0;
  private hit = 0;
  private hitAt = -FADE;
  private quiet = true;

  constructor(private readonly pad: () => Gamepad | null) {}

  private get actuator(): Actuator | null {
    return (this.pad()?.vibrationActuator as unknown as Actuator | undefined) ?? null;
  }
  /** O navegador deixa este controle vibrar? */
  get available(): boolean {
    return this.actuator !== null;
  }

  /** Uma vez por quadro. `active` falso para a vibração: menu, replay e demonstração. */
  update(s: CarSnapshot, brakeCut: number, active: boolean, time: number): void {
    const { hits, hitSpeed, hitCone } = s.body;
    if (hits > this.hits && active) {
      this.hit = hitCone ? 0.3 : 0.45 + 0.55 * clamp(hitSpeed / 14, 0, 1);
      this.hitAt = time;
      // Batida não espera a vez
      this.next = 0;
    }
    this.hits = hits;
    if (!active || this.strength === 0) {
      this.stop();
      return;
    }
    if (time < this.next) return;
    this.next = time + EVERY;
    const m = this.now;
    shakeOf(s, brakeCut, m);
    const bump = this.hit * clamp(1 - (time - this.hitAt) / FADE, 0, 1);
    m.strong = Math.max(m.strong, bump);
    m.weak = Math.max(m.weak, bump * 0.6);
    this.play(m);
  }

  /** Amostra curta, para acertar a força em Opções. */
  sample(): void {
    if (this.strength > 0) this.play({ strong: 0.5, weak: 0.5, left: 0, right: 0.5 });
    // Acaba sozinha: com o menu aberto, `update` não deve cortá-la
    this.quiet = true;
  }

  stop(): void {
    this.hitAt = -FADE;
    if (this.quiet) return;
    this.quiet = true;
    this.actuator?.reset().catch(() => {});
  }

  private play(m: Shake): void {
    const { actuator, strength: k } = this;
    if (!actuator) return;
    if (Math.max(m.strong, m.weak, m.left, m.right) < 0.02) {
      this.stop();
      return;
    }
    this.quiet = false;
    const triggers = actuator.effects?.includes('trigger-rumble') ?? false;
    actuator
      .playEffect(triggers ? 'trigger-rumble' : 'dual-rumble', {
        startDelay: 0,
        duration: LASTS,
        strongMagnitude: clamp(m.strong * k, 0, 1),
        weakMagnitude: clamp(m.weak * k, 0, 1),
        ...(triggers ? { leftTrigger: clamp(m.left * k, 0, 1), rightTrigger: clamp(m.right * k, 0, 1) } : {}),
      })
      // O controle pode ser desligado no meio
      .catch(() => {});
  }
}
