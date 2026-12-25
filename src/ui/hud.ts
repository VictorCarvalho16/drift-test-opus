import {
  clamp,
  DEG,
  GRAVITY,
  msToKmh,
  radToDeg,
  type AssistReport,
  type CarSnapshot,
  type RawControls,
} from '../contracts';

const BAND: [number, number] = [20, 45];
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHEELS = ['DE', 'DD', 'TE', 'TD'];
const WHEEL_NAMES = ['Dianteira esquerda', 'Dianteira direita', 'Traseira esquerda', 'Traseira direita'];

const polar = (deg: number, r: number): string => {
  const a = (deg - 90) * DEG;
  return `${(130 + Math.cos(a) * r).toFixed(1)} ${(128 + Math.sin(a) * r).toFixed(1)}`;
};
const arc = (from: number, to: number, r: number): string =>
  `M ${polar(from, r)} A ${r} ${r} 0 0 1 ${polar(to, r)}`;
const TICKS = [-60, -45, -30, -20, 0, 20, 30, 45, 60];

const TEMPLATE = `
<div class="hud-angle" role="img" aria-label="Ângulo de drift">
  <svg viewBox="0 0 260 122" width="300">
    <defs><pattern id="hatch" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <rect width="7" height="7" fill="#1fa3a3"/><rect width="2.4" height="7" fill="#0c4b4d"/></pattern></defs>
    <path d="${arc(-70, 70, 104)}" class="track"/>
    <path d="${arc(-BAND[1], -BAND[0], 104)}" class="band"/><path d="${arc(BAND[0], BAND[1], 104)}" class="band"/>
    ${TICKS.map((t) => `<path d="M ${polar(t, 88)} L ${polar(t, 94)}" class="tick"/>`).join('')}
    <g data-id="needle"><path d="M 130 14 L 124 34 L 136 34 Z" class="needle"/></g>
  </svg>
  <div class="angle-value"><b data-id="angle">0°</b><span data-id="verdict">Reto</span></div>
</div>
<div class="hud-tires panel" aria-label="Aderência dos pneus">
  <h3>Pneus</h3>
  <div class="tires">${WHEELS.map(
    (w, i) =>
      `<div class="tire" title="${WHEEL_NAMES[i]}"><i data-id="fill${i}"></i><em>${w}</em><b data-id="use${i}">0%</b><span data-id="note${i}"></span></div>`,
  ).join('')}</div>
  <p data-id="tirehint">100% é o pico de aderência</p>
</div>
<div class="hud-speed panel">
  <div><b data-id="speed">0</b><small>km/h</small></div><div class="gear" data-id="gear">1ª</div>
  <div class="rpm"><i data-id="rpm"></i></div><span data-id="rpmtext">900 rpm</span>
</div>
<div class="hud-input panel">
  <h3>Comandos <span class="assist" data-id="assist">ajuda agindo</span></h3>
  <label>Volante</label><div class="steer"><i data-id="steer"></i><u data-id="key"></u></div>
  <label>Acelerador</label><div class="bar"><i data-id="thr"></i><s data-id="cut"></s></div>
  <label>Freio</label><div class="bar brake"><i data-id="brk"></i></div>
  <p><u class="mark"></u> sua tecla <i class="mark"></i> resultado <s class="mark"></s> cortado pela ajuda</p>
</div>
<div class="hud-setup" data-id="setup"></div>
<div class="hud-keys" data-id="keys"></div>
<div class="hud-toast" data-id="toast" role="status"></div>`;

/** HUD em DOM. Ponteiros seguem o quadro; textos mudam a 10 Hz para não piscar. */
export class Hud {
  private readonly el: Record<string, HTMLElement> = {};
  private textClock = 0;
  private toastUntil = 0;
  private detailed = false;
  private assistHeat = 0;

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = TEMPLATE;
    root.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => (this.el[e.dataset.id!] = e));
  }

  show(v: boolean): void {
    this.root.hidden = !v;
  }
  scale(percent: number): void {
    this.root.style.setProperty('--hud', String(percent / 100));
  }
  toggleDetails(): boolean {
    this.detailed = !this.detailed;
    this.root.classList.toggle('detailed', this.detailed);
    return this.detailed;
  }
  setup(text: string): void {
    this.el.setup.textContent = text;
  }
  keys(text: string): void {
    this.el.keys.textContent = text;
  }
  toast(text: string, seconds = 3): void {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('on');
    this.toastUntil = performance.now() + seconds * 1000;
  }

  update(s: CarSnapshot, raw: RawControls, a: AssistReport, dt: number): void {
    const { el } = this;
    const deg = radToDeg(s.driftAngle);
    // Positivo = curva para a esquerda; o ponteiro vai para o lado da curva
    el.needle.setAttribute('transform', `rotate(${-clamp(deg, -70, 70).toFixed(1)} 130 128)`);
    el.steer.style.left = `${(50 - s.input.steer * 50).toFixed(1)}%`;
    el.key.style.left = `${50 - raw.steer * 50}%`;
    el.thr.style.width = `${(s.input.throttle * 100).toFixed(0)}%`;
    const cut = clamp(a.throttleCut, 0, 1 - s.input.throttle);
    el.cut.style.width = `${(cut * 100).toFixed(0)}%`;
    el.brk.style.width = `${(s.input.brake * 100).toFixed(0)}%`;
    el.rpm.style.width = `${clamp(s.rpm / 72, 0, 100).toFixed(1)}%`;
    el.rpm.classList.toggle('red', s.rpm > 6700);
    for (let i = 0; i < 4; i++)
      el[`fill${i}`].style.height = `${(clamp(s.wheels[i].peakUse, 0, 1) * 100).toFixed(0)}%`;
    const helping = a.throttleCut > 0.12 || a.brakeCut > 0.1 || a.steer > 6 * DEG;
    this.assistHeat = clamp(this.assistHeat + (helping ? dt * 6 : -dt * 3), 0, 1);

    const now = performance.now();
    if (this.toastUntil && now > this.toastUntil) {
      this.toastUntil = 0;
      el.toast.classList.remove('on');
    }
    if (now - this.textClock < 100) return;
    this.textClock = now;
    el.assist.classList.toggle('on', this.assistHeat > 0.4);
    const abs = Math.round(Math.abs(deg));
    el.angle.textContent = `${abs}°`;
    el.verdict.textContent =
      s.speed < 2 || abs < 6
        ? 'Reto'
        : abs < BAND[0]
          ? 'Pouco'
          : abs <= BAND[1]
            ? 'Boa faixa'
            : abs < 90
              ? 'Demais'
              : 'Rodou';
    el.speed.textContent = String(Math.round(msToKmh(s.speed)));
    el.gear.textContent = s.gear < 0 ? 'Ré' : `${s.gear}ª`;
    el.rpmtext.textContent = `${Math.round(s.rpm / 50) * 50} rpm${s.limiter ? ' · limite' : ''}`;
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i];
      const tile = el[`fill${i}`].parentElement!;
      tile.classList.toggle('sliding', w.sliding);
      tile.classList.toggle('air', !w.contact);
      el[`use${i}`].textContent = w.contact
        ? `${w.sliding ? '! ' : ''}${Math.min(999, Math.round(w.peakUse * 100))}%`
        : 'no ar';
      el[`note${i}`].textContent = this.detailed
        ? `${Math.round(w.load / GRAVITY)} kg · ${nf1.format(radToDeg(w.camber))}°`
        : '';
    }
    el.tirehint.textContent = this.detailed
      ? 'Carga e camber em relação ao chão'
      : s.wheels[2].sliding || s.wheels[3].sliding
        ? 'Traseira acima de 100% é normal no drift'
        : '100% é o pico de aderência';
  }
}
