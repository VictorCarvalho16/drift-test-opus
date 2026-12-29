import type { HoldAction, TapAction } from '../input';

export interface TouchPort {
  hold(actions: ReadonlySet<HoldAction>): void;
  tap(a: TapAction): void;
}

const HOLDS: { id: HoldAction; text: string; label: string; area: 'left' | 'right' }[] = [
  { id: 'left', text: '◀', label: 'Virar à esquerda', area: 'left' },
  { id: 'right', text: '▶', label: 'Virar à direita', area: 'left' },
  { id: 'clutch', text: 'Embreagem', label: 'Embreagem', area: 'left' },
  { id: 'handbrake', text: 'Freio de mão', label: 'Freio de mão', area: 'right' },
  { id: 'brake', text: 'Freio', label: 'Frear; parado, dá ré', area: 'right' },
  { id: 'throttle', text: 'Acelerar', label: 'Acelerar', area: 'right' },
];
const TAPS: { id: TapAction; text: string }[] = [
  { id: 'lab', text: 'Ajustes' },
  { id: 'camera', text: 'Câmera' },
  { id: 'photo', text: 'Foto' },
  { id: 'reset', text: 'Largada' },
];

export const isTouch = (): boolean => matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

/** Botões na tela, com o mesmo papel das teclas. O dedo pode deslizar de um botão para o outro. */
export class TouchPad {
  private readonly fingers = new Map<number, HoldAction | null>();
  private readonly buttons = new Map<HoldAction, HTMLElement>();
  private readonly held = new Set<HoldAction>();

  constructor(
    private readonly root: HTMLElement,
    private readonly port: TouchPort,
  ) {
    root.innerHTML =
      `<div class="touch-top">${TAPS.map((t) => `<button type="button" data-tap="${t.id}">${t.text}</button>`).join('')}</div>` +
      (['left', 'right'] as const)
        .map(
          (area) =>
            `<div class="touch-${area}">${HOLDS.filter((h) => h.area === area)
              .map((h) => `<div role="button" aria-label="${h.label}" data-hold="${h.id}">${h.text}</div>`)
              .join('')}</div>`,
        )
        .join('');
    root
      .querySelectorAll<HTMLElement>('[data-hold]')
      .forEach((e) => this.buttons.set(e.dataset.hold as HoldAction, e));
    root
      .querySelectorAll<HTMLElement>('[data-tap]')
      .forEach((e) => e.addEventListener('click', () => port.tap(e.dataset.tap as TapAction)));
    root.addEventListener('pointerdown', (e) => {
      const action = this.at(e);
      if (!action) return;
      e.preventDefault();
      this.fingers.set(e.pointerId, action);
      this.sync();
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.fingers.has(e.pointerId)) return;
      const action = this.at(e);
      if (action === this.fingers.get(e.pointerId)) return;
      this.fingers.set(e.pointerId, action);
      this.sync();
    });
    for (const end of ['pointerup', 'pointercancel'] as const)
      window.addEventListener(end, (e) => {
        if (this.fingers.delete(e.pointerId)) this.sync();
      });
    window.addEventListener('blur', () => this.clear());
    // O Safari ainda amplia a página com dois toques rápidos ou pinça
    root.addEventListener('touchstart', (e) => this.block(e), { passive: false });
    root.addEventListener('touchmove', (e) => this.block(e), { passive: false });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** `drive` falso deixa só os botões de cima: na demonstração, quem dirige é o jogo. */
  show(v: boolean, drive = true): void {
    this.root.hidden = !v;
    this.root.classList.toggle('demo', !drive);
    this.clear();
  }

  private clear(): void {
    this.fingers.clear();
    this.sync();
  }

  private block(e: TouchEvent): void {
    if (e.cancelable && (e.target as HTMLElement).closest('[data-hold]')) e.preventDefault();
  }

  private at(e: PointerEvent): HoldAction | null {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-hold]');
    return (hit?.dataset.hold as HoldAction | undefined) ?? null;
  }

  private sync(): void {
    this.held.clear();
    for (const a of this.fingers.values()) if (a) this.held.add(a);
    for (const [a, e] of this.buttons) {
      const pressed = this.held.has(a);
      e.classList.toggle('on', pressed);
      e.setAttribute('aria-pressed', String(pressed));
    }
    this.port.hold(this.held);
  }
}
