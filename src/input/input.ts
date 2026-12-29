import { clamp, stillFly, type FlyControls, type RawControls } from '../contracts';
import {
  allowedKey,
  DEFAULT_BINDINGS,
  PAD_PHOTO,
  PAD_TAPS,
  PHOTO_HOLDS,
  PHOTO_TAPS,
  TAPS,
  type Action,
  type Bindings,
  type HoldAction,
  type PhotoTap,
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

/** Dentro de outra página, o navegador pode proibir o controle, e aí a leitura dá erro. */
function listPads(): readonly (Gamepad | null)[] {
  try {
    return navigator.getGamepads();
  } catch {
    return [];
  }
}

/** Campos de texto. Caixas de seleção e controles deslizantes não prendem as teclas do menu. */
const TYPING = 'textarea, input:not([type=range], [type=checkbox], [type=radio], [type=file])';

/** Pedidos do controle com o menu aberto. */
export type MenuMove = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'prev' | 'next';
const PAD_MENU: Partial<Record<number, MenuMove>> = { 0: 'ok', 1: 'back', 4: 'prev', 5: 'next' };
/** Direcional segurado: espera antes de repetir, e o intervalo entre repetições (ms). */
const REPEAT_AFTER = 400;
const REPEAT_EVERY = 110;
const LT = 6;
const RT = 7;

/** Lê teclado e gamepad e entrega o pedido do jogador. Não conhece a simulação. */
export class Input {
  /** Enquanto falso, as teclas de dirigir são ignoradas e não bloqueiam a página. */
  get driving(): boolean {
    return this.drives;
  }
  set driving(on: boolean) {
    if (on === this.drives) return;
    this.drives = on;
    // O botão que abriu ou fechou o menu só volta a valer depois de solto
    this.stale = this.padDown.map((down, i) => down && i !== LT && i !== RT);
    this.moving = 'held';
  }
  private drives = false;
  /** Modo foto: teclado e controle movem a câmera, lida em `fly`, e não chegam ao carro nem ao menu. */
  get flying(): boolean {
    return this.flies;
  }
  set flying(on: boolean) {
    if (on === this.flies) return;
    this.flies = on;
    this.release();
    // O que já estava apertado ao dirigir só vale depois de solto, gatilhos e analógicos inclusive
    this.stale = [...this.padDown];
    this.sticksHeld = true;
    this.moving = 'held';
    Object.assign(this.fly, stillFly());
  }
  private flies = false;
  private sticksHeld = false;
  readonly fly: FlyControls = stillFly();
  onPhoto: (a: PhotoTap) => void = () => {};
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
  /** Controle em uso agora. */
  pad: Gamepad | null = null;
  private padDown: boolean[] = [];
  private stale: boolean[] = [];
  /** Direção segurada no menu; `held` espera soltar o que já estava apertado. */
  private moving: MenuMove | 'held' | null = null;
  private repeatAt = 0;
  private shift = 0;

  constructor(
    private readonly onTap: (a: TapAction) => void,
    private readonly onMove: (m: MenuMove) => void = () => {},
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
    if (this.flies) {
      this.photoKey(e, pressed);
      return;
    }
    const action = this.codes.get(e.code);
    if (!pressed) this.down.delete(e.code);
    if (!action || e.ctrlKey || e.altKey || e.metaKey) return;
    const tap = (TAPS as readonly string[]).includes(action);
    if (!this.driving && !(tap && (action === 'pause' || action === 'lab' || action === 'photo'))) return;
    e.preventDefault();
    if (!pressed || e.repeat) return;
    this.source = 'teclado';
    if (tap) this.tap(action as TapAction);
    else this.down.add(e.code);
  }

  private photoKey(e: KeyboardEvent, pressed: boolean): void {
    if (!pressed) this.down.delete(e.code);
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    // As setas mudam o controle deslizante do zoom quando ele tem o foco
    if (e.code.startsWith('Arrow') && e.target instanceof Element && e.target.matches('input')) return;
    const own = this.codes.get(e.code);
    const hold = PHOTO_HOLDS[e.code];
    const tap = PHOTO_TAPS[e.code] ?? (!hold && (own === 'photo' || own === 'pause') ? 'exit' : undefined);
    if (!hold && !tap) return;
    e.preventDefault();
    if (!pressed || e.repeat) return;
    this.source = 'teclado';
    if (tap) this.onPhoto(tap);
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
    if (this.flies) {
      this.pollPhoto();
      // Se o controle encerrou o modo, esta leitura já é do carro
      if (this.flies) return;
    }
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

  private pollPhoto(): void {
    const { fly } = this;
    Object.assign(fly, stillFly());
    for (const code of this.down) {
      const [axis, sign] = PHOTO_HOLDS[code]!;
      fly[axis] += sign;
    }
    const pad = this.findPad();
    if (!pad) return;
    // Estes pedidos podem encerrar o modo: por último
    const taps: PhotoTap[] = [];
    pad.buttons.forEach((b, i) => {
      if (b.pressed && !this.padDown[i]) {
        this.source = 'gamepad';
        if (PAD_PHOTO[i]) taps.push(PAD_PHOTO[i]);
      }
      this.padDown[i] = b.pressed;
      if (!b.pressed) this.stale[i] = false;
    });
    const [x, y, u, v] = [0, 1, 2, 3].map((i) => stickCurve(pad.axes[i] ?? 0, this.deadzone));
    const sticks = Math.abs(x) + Math.abs(y) + Math.abs(u) + Math.abs(v) > 0;
    if (!sticks) this.sticksHeld = false;
    else if (!this.sticksHeld) {
      this.source = 'gamepad';
      fly.right += x;
      fly.forward -= y;
      fly.yaw -= u;
      fly.pitch -= v;
    }
    const value = (i: number): number => (this.stale[i] ? 0 : (pad.buttons[i]?.value ?? 0));
    fly.up += triggerCurve(value(RT)) - triggerCurve(value(LT));
    fly.zoom += value(5) - value(4);
    for (const k of Object.keys(fly) as (keyof FlyControls)[]) fly[k] = clamp(fly[k], -1, 1);
    for (const t of taps) this.onPhoto(t);
  }

  /** O pedido de marcha vale para um único passo da simulação. */
  consumeShift(out: RawControls): void {
    out.shift = this.shift = 0;
  }

  private findPad(): Gamepad | null {
    let pad: Gamepad | null = null;
    for (const p of listPads()) if (p?.connected && p.mapping === 'standard') pad ??= p;
    this.pad = pad;
    this.padName = pad?.id ?? '';
    return pad;
  }

  private gamepad(out: RawControls): void {
    const pad = this.findPad();
    if (!pad) return;
    pad.buttons.forEach((b, i) => {
      const fresh = b.pressed && !this.padDown[i];
      this.padDown[i] = b.pressed;
      if (!b.pressed) this.stale[i] = false;
      if (!fresh) return;
      this.source = 'gamepad';
      const tap = PAD_TAPS[i];
      if (this.driving || tap === 'pause') {
        if (tap) this.tap(tap);
      } else if (PAD_MENU[i]) this.onMove(PAD_MENU[i]);
    });
    if (!this.driving) this.menuMove(pad);
    const value = (i: number): number => (this.stale[i] ? 0 : pad.buttons[i].value);
    const steer = -stickCurve(pad.axes[0], this.deadzone);
    if (steer !== 0 || value(4) > 0) this.source = 'gamepad';
    if (steer !== 0) out.steer = steer;
    out.throttle = Math.max(out.throttle, triggerCurve(value(RT)));
    out.brake = Math.max(out.brake, triggerCurve(value(LT)));
    out.handbrake = Math.max(out.handbrake, value(0));
    out.clutch = Math.max(out.clutch, value(4));
    const look = pad.axes[2] ?? 0;
    if (Math.abs(look) > 0.25) this.look = -look;
    if (pad.buttons[11]?.pressed) this.lookBack = true;
  }

  /** Direcional ou analógico esquerdo andam pelo menu, com repetição enquanto segurados. */
  private menuMove(pad: Gamepad): void {
    const [x, y] = pad.axes;
    const on = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
    // Para mudar de direção é preciso inclinar bem; para continuar, basta metade
    const need = this.moving ? 0.4 : 0.6;
    const wide = Math.abs(x) > Math.abs(y);
    const to: MenuMove | null =
      on(12) || (!wide && y < -need)
        ? 'up'
        : on(13) || (!wide && y > need)
          ? 'down'
          : on(14) || (wide && x < -need)
            ? 'left'
            : on(15) || (wide && x > need)
              ? 'right'
              : null;
    const time = performance.now();
    if (to === null) this.moving = null;
    else if (this.moving === 'held') return;
    else if (to !== this.moving) {
      this.moving = to;
      this.repeatAt = time + REPEAT_AFTER;
      this.source = 'gamepad';
      this.onMove(to);
    } else if (time >= this.repeatAt) {
      this.repeatAt = time + REPEAT_EVERY;
      this.onMove(to);
    }
  }
}
