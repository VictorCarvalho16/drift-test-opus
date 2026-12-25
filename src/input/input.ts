import { clamp, type RawControls } from '../contracts';
import { DEFAULT_BINDINGS, PAD_TAPS, TAPS, type Action, type HoldAction, type TapAction } from './bindings';

const HALF = 0.55;
const STEER_DEADZONE = 0.12;
const TRIGGER_DEADZONE = 0.04;

/** Curva do analógico: zona morta reescalada, sem salto, e resposta mais suave no centro. */
export function stickCurve(x: number): number {
  const m = clamp((Math.abs(x) - STEER_DEADZONE) / (0.98 - STEER_DEADZONE), 0, 1);
  return Math.sign(x) * Math.pow(m, 1.4);
}
export const triggerCurve = (x: number): number =>
  clamp((x - TRIGGER_DEADZONE) / (0.98 - TRIGGER_DEADZONE), 0, 1);

/** Lê teclado e gamepad e entrega o pedido do jogador. Não conhece a simulação. */
export class Input {
  /** Enquanto falso, as teclas de dirigir são ignoradas e não bloqueiam a página. */
  driving = false;
  source: 'teclado' | 'gamepad' | 'toque' = 'teclado';
  /** Botões da tela segurados agora. */
  private touch: ReadonlySet<HoldAction> = new Set();
  look = 0;
  lookBack = false;
  private readonly down = new Set<string>();
  private readonly codes = new Map<string, Action>();
  private padDown: boolean[] = [];
  private shift = 0;

  constructor(
    private readonly onTap: (a: TapAction) => void,
    target: Window = window,
  ) {
    for (const [action, codes] of Object.entries(DEFAULT_BINDINGS))
      for (const c of codes) this.codes.set(c, action as Action);
    target.addEventListener('keydown', (e) => this.key(e, true));
    target.addEventListener('keyup', (e) => this.key(e, false));
    // Sem isto, uma tecla fica presa ao trocar de janela
    target.addEventListener('blur', () => this.release());
  }

  release(): void {
    this.down.clear();
    this.shift = 0;
  }

  hold(actions: ReadonlySet<HoldAction>): void {
    this.touch = actions;
    if (actions.size) this.source = 'toque';
  }

  private key(e: KeyboardEvent, pressed: boolean): void {
    const action = this.codes.get(e.code);
    if (!pressed) this.down.delete(e.code);
    if (!action || e.ctrlKey || e.altKey || e.metaKey) return;
    const tap = (TAPS as readonly string[]).includes(action);
    if (!this.driving && !(tap && (action === 'pause' || action === 'lab'))) return;
    e.preventDefault();
    if (!pressed || e.repeat) return;
    this.source = 'teclado';
    if (tap) this.tap(action as TapAction);
    else this.down.add(e.code);
  }

  private tap(a: TapAction): void {
    if (a === 'shiftUp') this.shift = 1;
    else if (a === 'shiftDown') this.shift = -1;
    else this.onTap(a);
  }

  private held(a: HoldAction): boolean {
    if (this.driving && this.touch.has(a)) return true;
    for (const c of DEFAULT_BINDINGS[a]) if (this.down.has(c)) return true;
    return false;
  }

  /** Uma vez por quadro: o navegador só atualiza o gamepad nesse ritmo. */
  poll(out: RawControls): void {
    out.throttle = this.held('throttle') ? 1 : this.held('halfThrottle') ? HALF : 0;
    out.brake = this.held('brake') ? 1 : 0;
    out.steer = (this.held('left') ? 1 : 0) - (this.held('right') ? 1 : 0);
    out.handbrake = this.held('handbrake') ? 1 : 0;
    out.clutch = this.held('clutch') ? 1 : 0;
    this.look = (this.held('lookLeft') ? 1 : 0) - (this.held('lookRight') ? 1 : 0);
    this.lookBack = this.held('lookBack');
    this.gamepad(out);
    out.shift = this.shift;
  }

  /** O pedido de marcha vale para um único passo da simulação. */
  consumeShift(out: RawControls): void {
    out.shift = this.shift = 0;
  }

  private gamepad(out: RawControls): void {
    let pad: Gamepad | null = null;
    for (const p of navigator.getGamepads()) if (p?.connected && p.mapping === 'standard') pad ??= p;
    if (!pad) return;
    pad.buttons.forEach((b, i) => {
      if (b.pressed && !this.padDown[i]) {
        this.source = 'gamepad';
        const tap = PAD_TAPS[i];
        if (tap && (this.driving || tap === 'pause' || tap === 'lab')) this.tap(tap);
      }
      this.padDown[i] = b.pressed;
    });
    const steer = -stickCurve(pad.axes[0]);
    if (steer !== 0) this.source = 'gamepad';
    if (!this.driving) return;
    if (steer !== 0) out.steer = steer;
    out.throttle = Math.max(out.throttle, triggerCurve(pad.buttons[7].value));
    out.brake = Math.max(out.brake, triggerCurve(pad.buttons[6].value));
    out.handbrake = Math.max(out.handbrake, pad.buttons[0].value);
    out.clutch = Math.max(out.clutch, pad.buttons[4].value);
    const look = pad.axes[2] ?? 0;
    if (Math.abs(look) > 0.25) this.look = -look;
    if (pad.buttons[11]?.pressed) this.lookBack = true;
  }
}
