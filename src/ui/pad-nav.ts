import type { MenuMove } from '../input';

/** Digitar e escolher arquivo pedem teclado e mouse: o controle passa direto por eles. */
const ITEMS = 'button:not(:disabled), summary, select, input[type=range], input[type=checkbox]';
const box = (e: Element): DOMRect =>
  (e instanceof HTMLInputElement && e.type === 'checkbox'
    ? (e.closest('label') ?? e)
    : e
  ).getBoundingClientRect();
const gap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, a0 - b1, b0 - a1);

/** Item mais próximo na direção pedida: primeiro a distância, depois o quanto está desalinhado. */
function nearest(from: DOMRect, list: Element[], dir: 'up' | 'down' | 'left' | 'right'): Element | null {
  let best: Element | null = null;
  let least = Infinity;
  const flat = dir === 'left' || dir === 'right';
  for (const e of list) {
    const r = box(e);
    const ahead = {
      down: r.top - from.bottom,
      up: from.top - r.bottom,
      right: r.left - from.right,
      left: from.left - r.right,
    }[dir];
    if (ahead < -4) continue;
    const off = flat
      ? gap(from.top, from.bottom, r.top, r.bottom)
      : gap(from.left, from.right, r.left, r.right);
    // Para os lados, só na mesma linha
    if (flat && off > 0) continue;
    const skew = flat ? Math.abs(r.top - from.top) : Math.abs(r.left - from.left);
    const score = ahead + off * 2 + skew * 0.05;
    if (score < least) {
      least = score;
      best = e;
    }
  }
  return best;
}

function change(e: HTMLElement, by: 1 | -1): boolean {
  if (e instanceof HTMLSelectElement) {
    const next = e.selectedIndex + by;
    if (next < 0 || next >= e.options.length) return true;
    e.selectedIndex = next;
    e.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (e instanceof HTMLInputElement && e.type === 'range') {
    const steps = (Number(e.max) - Number(e.min)) / (Number(e.step) || 1);
    // Uns 20 toques de ponta a ponta, por mais fino que seja o controle
    const n = Math.max(1, Math.round(steps / 20));
    if (by > 0) e.stepUp(n);
    else e.stepDown(n);
    e.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  return false;
}

/** Leva o foco pelo menu com o controle. Devolve falso quando o pedido é de quem chamou (voltar e abas). */
export function padNavigate(root: HTMLElement, move: MenuMove): boolean {
  if (move === 'back' || move === 'prev' || move === 'next') return false;
  const visible = [...root.querySelectorAll<HTMLElement>(ITEMS)].filter((e) => e.getClientRects().length > 0);
  const now = document.activeElement as HTMLElement | null;
  const focus = (e: Element | null | undefined): void => {
    if (!(e instanceof HTMLElement)) return;
    e.focus({ preventScroll: true });
    (e.closest('label') ?? e).scrollIntoView({ block: 'center' });
  };
  const inBody = (e: Element): boolean => e.closest('nav') === null;
  if (!now || now === document.body || !root.contains(now)) {
    focus(root.querySelector('#start') ?? visible.find(inBody) ?? visible[0]);
    return true;
  }
  if (move === 'ok') {
    if (visible.includes(now) && !(now instanceof HTMLSelectElement)) now.click();
    return true;
  }
  if ((move === 'left' || move === 'right') && change(now, move === 'right' ? 1 : -1)) return true;
  const others = visible.filter((e) => e !== now);
  // As abas ficam paradas no alto enquanto o resto rola: só entram quando acaba o conteúdo
  const here = others.filter((e) => inBody(e) === inBody(now));
  let to = nearest(box(now), here, move);
  if (!to && move === 'down' && !inBody(now)) to = others.find(inBody) ?? null;
  if (!to && move === 'up' && inBody(now)) to = root.querySelector('[role=tab][aria-selected=true]');
  focus(to);
  return true;
}
