import { clamp, type RawControls } from '../contracts';
import {
  allowedKey,
  DEFAULT_BINDINGS,
  PAD_TAPS,
  TAPS,
  type Action,
  type Bindings,
  type HoldAction,
  type TapAction,
} from './bindings';

const HALF = 0.55;
export const STEER_DEADZONE = 0.12;
const TRIGGER_DEADZONE = 0.04;

/** Curva do analógico: zona morta reescalada, sem salto, e resposta mais suave no centro. */
export function stickCurve(x: number, deadzone = STEER_DEADZONE): number {
  const m = clamp((Math.abs(x) - deadzone) / (0.98 - deadzone), 0, 1);
  return Math.sign(x) * Math.pow(m, 1.4);
}
export const triggerCurve = (x: number): number =>
  clamp((x - TRIGGER_DEADZONE) / (0.98 - TRIGGER_DEADZONE), 0, 1);

/** Lê teclado e gamepad e entrega o pedido do jogador. Não conhece a simulação. */
/** Campos de texto. Caixas de seleção e controles deslizantes não prendem as teclas do menu. */
const TYPING = 'textarea, input:not([type=range], [type=checkbox], [type=radio], [type=file])';

export class Input {
  /** Enquanto falso, as teclas de dirigir são ignoradas e não bloqueiam a página. */
  driving = false;
  source: 'teclado' | 'gamepad' | 'toque' = 'teclado';
  /** Zona morta do analógico, de 0 a 0,3. */
  deadzone = STEER_DEADZONE;
  /** Nome do controle em uso; vazio sem controle. */
  padName = '';
  /** Botões da tela segurados agora. */
  private touch: ReadonlySet<HoldAction> = new Set();
  look = 0;
  lookBack = false;
  private readonly down = new Set<string>();
  private readonly codes = new Map<string, Action>();
  private bindings: Bindings = DEFAULT_BINDINGS;
  private listener: ((code: string | null) => void) | null = null;
  private padDown: boolean[] = [];
  private shift = 0;

  constructor(
    private readonly onTap: (a: TapAction) => void,
    target: Window = window,
  ) {
    this.setBindings(DEFAULT_BINDINGS);
    target.addEventListener('keydown', (e) => this.key(e, true));
    target.addEventListener('keyup', (e) => this.key(e, false));
    // Sem isto, uma tecla fica presa ao trocar de janela
    target.addEventListener('blur', () => this.release());
  }

  setBindings(b: Bindings): void {
    this.bindings = b;
    this.codes.clear();
    for (const [action, codes] of Object.entries(b))
      for (const c of codes) this.codes.set(c, action as Action);
    this.release();
  }
  /** Entrega a próxima tecla apertada: vazio se ela não pode ser usada, nulo se a pessoa desistiu (Esc). */
  capture(done: ((code: string | null) => void) | null): void {
    this.listener = done;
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
    if (this.listener) {
      if (!pressed || e.repeat) return;
      e.preventDefault();
      const done = this.listener;
      this.listener = null;
      done(e.code === 'Escape' ? null : allowedKey(e.code) ? e.code : '');
      return;
    }
    // Digitando o nome de um ajuste
    if (!this.driving && e.target instanceof Element && e.target.closest(TYPING)) return;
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
    for (const c of this.bindings[a]) if (this.down.has(c)) return true;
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
    if (!pad) {
      this.padName = '';
      return;
    }
    this.padName = pad.id;
    pad.buttons.forEach((b, i) => {
      if (b.pressed && !this.padDown[i]) {
        this.source = 'gamepad';
        const tap = PAD_TAPS[i];
        if (tap && (this.driving || tap === 'pause' || tap === 'lab')) this.tap(tap);
      }
      this.padDown[i] = b.pressed;
    });
    const steer = -stickCurve(pad.axes[0], this.deadzone);
    if (steer !== 0) this.source = 'gamepad';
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
