export interface PhotoPointerPort {
  /** Falso fora do modo foto: os toques seguem para o menu. */
  active(): boolean;
  /** Um dedo ou o mouse, em pixels. */
  drag(dx: number, dy: number): void;
  /** Dois dedos: quanto o meio deles andou e quanto eles se afastaram, em pixels. */
  slide(dx: number, dy: number, spread: number): void;
  /** Roda do mouse; positivo aproxima. */
  wheel(by: number): void;
  /** Toque ou clique sem arrastar. */
  tap(): void;
}
/** Andou mais que isto (px): foi arrasto, não toque. */
const SLOP = 8;

/** Mouse e dedos no modo foto. Só conta o que começa no fundo, fora da barra. */
export class PhotoPointer {
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private travel = 0;

  constructor(root: HTMLElement, port: PhotoPointerPort) {
    root.addEventListener('pointerdown', (e) => {
      if (!port.active() || e.target !== root || e.button !== 0 || this.fingers.size === 2) return;
      this.travel = this.fingers.size ? Infinity : 0;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      root.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f || !port.active()) return;
      const dx = e.clientX - f.x;
      const dy = e.clientY - f.y;
      this.travel += Math.abs(dx) + Math.abs(dy);
      let other: { x: number; y: number } | null = null;
      for (const [id, g] of this.fingers) if (id !== e.pointerId) other = g;
      if (!other) port.drag(dx, dy);
      else {
        const before = Math.hypot(f.x - other.x, f.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        // Cada dedo avisa em separado: a metade de cada um soma o movimento do meio
        port.slide(dx / 2, dy / 2, after - before);
      }
      f.x = e.clientX;
      f.y = e.clientY;
    });
    for (const end of ['pointerup', 'pointercancel'] as const)
      root.addEventListener(end, (e) => {
        if (!this.fingers.delete(e.pointerId) || this.fingers.size) return;
        if (end === 'pointerup' && this.travel < SLOP && port.active()) port.tap();
      });
    root.addEventListener(
      'wheel',
      (e) => {
        if (!port.active()) return;
        e.preventDefault();
        // O Firefox conta em linhas; os outros, em pixels
        const pixels = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        port.wheel(Math.max(-1, Math.min(1, -pixels / 100)));
      },
      { passive: false },
    );
  }
}
