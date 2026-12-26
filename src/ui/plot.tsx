import { useEffect, useRef } from 'preact/hooks';
import { nf } from './setup-info';
import type { Cursor } from './state';

export interface PlotLine {
  name: string;
  data: Float32Array;
}
export interface PlotProps {
  label: string;
  unit: string;
  lines: readonly PlotLine[];
  range: readonly [number, number];
  band?: readonly [number, number];
  /** Cursor em segundos ou em fração, conforme `span`. */
  cursor: Cursor;
  span: number;
  onPoint(at: number): void;
  /** O que o eixo horizontal mede, para leitor de tela. */
  axis: string;
}
const W = 300;
const H = 60;

/** Gráfico de linhas com cursor. O cursor anda sem redesenhar as linhas. */
export function Plot({ label, unit, lines, range, band, cursor, span, onPoint, axis }: PlotProps) {
  const hair = useRef<HTMLElement>(null);
  const values = useRef<(HTMLElement | null)[]>([]);
  const digits = range[1] - range[0] <= 3 ? 1 : 0;
  const [lo, hi] = range;
  const y = (v: number): number => H - (Math.min(1, Math.max(0, (v - lo) / (hi - lo))) * (H - 4) + 2);
  useEffect(
    () =>
      cursor.listen((t) => {
        const k = span > 0 ? Math.min(1, Math.max(0, t / span)) : 0;
        if (hair.current) hair.current.style.left = `${k * 100}%`;
        lines.forEach((l, i) => {
          const el = values.current[i];
          const v = l.data[Math.round(k * (l.data.length - 1))] ?? 0;
          const text = nf(v, digits);
          if (el) el.textContent = text === '−0' ? '0' : text;
        });
      }),
    [cursor, lines, span, digits],
  );
  const point = (e: PointerEvent): void => {
    if (e.type === 'pointermove' && e.buttons === 0) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onPoint(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * span);
  };
  return (
    <section class="plot">
      <header>
        <h4>{label}</h4>
        {lines.map((l, i) => (
          <span key={l.name} class="plot-value">
            <i class={`swatch s${i}`} aria-hidden="true" />
            {lines.length > 1 && <em>{l.name}</em>}
            <b ref={(el) => void (values.current[i] = el)}>0</b>
            {unit}
          </span>
        ))}
      </header>
      <div class="plot-area" onPointerDown={point} onPointerMove={point}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${label} ao longo ${axis}`}
        >
          {band && <rect x="0" width={W} y={y(band[1])} height={y(band[0]) - y(band[1])} class="plot-band" />}
          {lo < 0 && hi > 0 && <path d={`M 0 ${y(0)} H ${W}`} class="plot-zero" />}
          {lines.map((l, i) => (
            <path key={l.name} d={path(l.data, y)} class={`plot-line s${i}`} />
          ))}
        </svg>
        <span class="plot-top">{nf(hi, digits)}</span>
        <span class="plot-bottom">{nf(lo, digits)}</span>
        <i class="plot-hair" ref={hair} />
      </div>
    </section>
  );
}
const path = (d: Float32Array, y: (v: number) => number): string => {
  let out = '';
  for (let i = 0; i < d.length; i++)
    out += `${i ? 'L' : 'M'}${((i / Math.max(1, d.length - 1)) * W).toFixed(1)} ${y(d[i]).toFixed(1)}`;
  return out;
};
