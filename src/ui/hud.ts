import {
  clamp,
  DEG,
  GRAVITY,
  isAutoClutch,
  msToKmh,
  radToDeg,
  type AssistReport,
  type CarSnapshot,
  type ModeView,
  type RawControls,
} from '../contracts';
import type { HudProfile, InputPanel } from './state';

/** O que o painel mostra além do carro. Objeto reaproveitado. */
export interface HudExtra {
  /** Comparação A/B em andamento; vazio esconde. */
  ab: string;
  /** Posição no trecho medido, de 0 a 1; negativo fora dele. */
  abAt: number;
}

const BAND: [number, number] = [20, 45];
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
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
      <rect width="7" height="7" fill="var(--ag-ice-cyan)"/><rect width="2.4" height="7" fill="#176c82"/></pattern></defs>
    <path d="${arc(-70, 70, 104)}" class="track"/>
    <path d="${arc(-BAND[1], -BAND[0], 104)}" class="band"/><path d="${arc(BAND[0], BAND[1], 104)}" class="band"/>
    ${TICKS.map((t) => `<path d="M ${polar(t, 88)} L ${polar(t, 94)}" class="tick"/>`).join('')}
    <g data-id="needle"><path d="M 130 14 L 124 34 L 136 34 Z" class="needle"/></g>
  </svg>
  <div class="angle-value"><small>Ângulo</small><b data-id="angle">0°</b><span data-id="verdict">Reto</span></div>
</div>
<div class="hud-left">
  <div class="hud-setup" data-id="setup"></div>
  <div class="hud-mode panel" data-id="mode" hidden>
    <h3 data-id="modetitle"></h3>
    <div class="points" data-id="points" hidden><b data-id="total">0</b><span data-id="combo"></span></div>
    <p data-id="modetext"></p>
    <div class="meter" data-id="modemeter"><i data-id="modefill"></i></div>
    <button type="button" data-id="skip" hidden>Pular demonstração</button>
  </div>
  <div class="hud-ab panel" data-id="ab" hidden>
    <p data-id="abtext"></p><div class="meter"><i data-id="abfill"></i></div>
  </div>
</div>
<div class="hud-tires panel" aria-label="Aderência e peso nos pneus">
  <h3>Pneus e peso</h3>
  <div class="tires-row"><div class="tires">${WHEELS.map(
    (w, i) =>
      `<div class="tire" title="${WHEEL_NAMES[i]}"><i data-id="fill${i}"></i><em>${w}</em><b data-id="use${i}">0%</b><span data-id="note${i}"></span></div>`,
  ).join('')}</div>
  <div class="weight" title="Para onde foi o peso"><i data-id="weight"></i></div></div>
  <p data-id="weighttext">Peso: 53% na frente</p>
  <p data-id="tirehint">100% é o pico de aderência</p>
</div>
<div class="hud-speed panel">
  <div><b data-id="speed">0</b><small>km/h</small></div><div class="gear" data-id="gear">1ª</div>
  <div class="rpm"><i data-id="rpm"></i></div>
  <div class="boost" data-id="turbo" role="img" aria-label="Pressão do turbo" hidden><span>Turbo</span><div><i data-id="boost"></i></div></div>
  <p class="speed-foot"><span data-id="rpmtext">900 rpm</span><span class="hud-fps" data-id="fps" hidden></span></p>
</div>
<div class="hud-input panel">
  <h3>Comandos</h3>
  <div class="control wide"><label>Volante</label><div class="steer"><i data-id="steer"></i><u data-id="key"></u></div></div>
  <div class="control"><label>Acelerador</label><div class="bar"><i data-id="thr"></i><s data-id="cut"></s></div></div>
  <div class="control"><label>Freio</label><div class="bar brake"><i data-id="brk"></i></div></div>
  <div class="control"><label>Freio de mão</label><div class="bar hand"><i data-id="hand"></i></div></div>
  <div class="clutch">
    <span>Embreagem <span data-id="clutchkey"></span></span>
    <b data-id="clutchvalue">0%</b>
    <div class="bar"><i data-id="clutch"></i></div>
  </div>
  <p class="legend"><u class="mark"></u> sua tecla <i class="mark"></i> resultado <s class="mark"></s> cortado pela ajuda</p>
  <div class="assist" data-id="assist"><b>◆ Ajuda</b> <span data-id="assisttext"></span></div>
</div>
<div class="hud-keys" data-id="keys"></div>
<div class="hud-toast" data-id="toast" role="status"></div>`;

/** HUD em DOM. Ponteiros seguem o quadro; textos mudam a 10 Hz para não piscar. */
export class Hud {
  private readonly el: Record<string, HTMLElement> = {};
  private textClock = 0;
  private toastUntil = 0;
  private detailed = false;
  private assistHeat = 0;
  /** Quando cada roda mudou de aviso: ninguém troca de cor mais de duas vezes por segundo. */
  private readonly slidAt = [0, 0, 0, 0];

  constructor(
    private readonly root: HTMLElement,
    skipDemo: () => void,
  ) {
    root.innerHTML = TEMPLATE;
    root.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => (this.el[e.dataset.id!] = e));
    this.el.skip.addEventListener('click', skipDemo);
  }

  show(v: boolean): void {
    this.root.hidden = !v;
  }
  scale(percent: number): void {
    this.root.style.setProperty('--hud', String(percent / 100));
  }
  /** O que fica na tela; o corte é feito no CSS. */
  profile(v: HudProfile): void {
    this.root.dataset.profile = v;
  }
  /** Comandos em qualquer perfil, em nenhum, ou como o perfil manda. */
  inputPanel(v: InputPanel): void {
    this.root.dataset.input = v;
  }
  /** Vazio esconde. */
  fps(text: string): void {
    hide(this.el.fps, text === '');
    write(this.el.fps, text);
  }
  /** Sem troca de cor: o aviso fica só no texto. */
  steady(v: boolean): void {
    this.root.classList.toggle('steady', v);
  }
  toggleDetails(): boolean {
    this.detailed = !this.detailed;
    this.root.classList.toggle('detailed', this.detailed);
    return this.detailed;
  }
  /** `lag`: o turbo do ajuste tem atraso, e vale mostrar quanto ele está cheio. */
  setup(text: string, lag: boolean): void {
    this.el.setup.textContent = text;
    hide(this.el.turbo, !lag);
  }
  keys(text: string, clutchKey: string): void {
    write(this.el.clutchkey, clutchKey);
    this.el.keys.textContent = text;
  }
  toast(text: string, seconds = 3): void {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('on');
    this.toastUntil = performance.now() + seconds * 1000;
  }

  update(s: CarSnapshot, raw: RawControls, a: AssistReport, dt: number, view: ModeView, x: HudExtra): void {
    const { el } = this;
    const deg = radToDeg(s.driftAngle);
    // Positivo = curva para a esquerda; o ponteiro vai para o lado da curva
    el.needle.setAttribute('transform', `rotate(${-clamp(deg, -70, 70).toFixed(1)} 130 128)`);
    el.steer.style.left = `${(50 - s.input.steer * 50).toFixed(1)}%`;
    el.key.style.left = `${50 - raw.steer * 50}%`;
    el.thr.style.width = `${(s.input.throttle * 100).toFixed(0)}%`;
    el.hand.style.width = `${(s.input.handbrake * 100).toFixed(0)}%`;
    // A embreagem acompanha cada quadro, inclusive toques mais curtos que o intervalo dos textos.
    const clutch = Math.round(s.input.clutch * 100) + '%';
    const auto = isAutoClutch(s.input, raw);
    el.clutch.style.width = clutch;
    write(el.clutchvalue, auto ? 'Auto ' + clutch : clutch);
    const cut = clamp(a.throttleCut, 0, 1 - s.input.throttle);
    el.cut.style.width = `${(cut * 100).toFixed(0)}%`;
    el.brk.style.width = `${(s.input.brake * 100).toFixed(0)}%`;
    el.rpm.style.width = `${clamp(s.rpm / 72, 0, 100).toFixed(1)}%`;
    el.rpm.classList.toggle('red', s.rpm > 6700);
    el.boost.style.width = `${(s.boost * 100).toFixed(0)}%`;
    for (let i = 0; i < 4; i++)
      el[`fill${i}`].style.height = `${(clamp(s.wheels[i].peakUse, 0, 1) * 100).toFixed(0)}%`;
    const w0 = s.wheels[0];
    const w1 = s.wheels[1];
    const w2 = s.wheels[2];
    const load = Math.max(1, w0.load + w1.load + w2.load + s.wheels[3].load);
    const front = (w0.load + w1.load) / load;
    const left = (w0.load + w2.load) / load;
    // A bolinha anda o dobro: metade do quadro já é muito peso
    el.weight.style.left = `${clamp(50 - (left - 0.5) * 170, 6, 94).toFixed(1)}%`;
    el.weight.style.top = `${clamp(50 - (front - 0.5) * 170, 6, 94).toFixed(1)}%`;
    const helping = a.throttleCut > 0.12 || a.brakeCut > 0.1 || a.steer > 6 * DEG;
    this.assistHeat = clamp(this.assistHeat + (helping ? dt * 6 : -dt * 3), 0, 1);

    const now = performance.now();
    if (this.toastUntil && now > this.toastUntil) {
      this.toastUntil = 0;
      el.toast.classList.remove('on');
    }
    if (now - this.textClock < 100) return;
    this.textClock = now;
    this.mode(view, x);
    const on = this.assistHeat > 0.4;
    el.assist.classList.toggle('on', on);
    if (helping || !on) {
      const steer = Math.round(Math.abs(radToDeg(a.steer)));
      const gas = Math.round(a.throttleCut * 100);
      const brake = Math.round(a.brakeCut * 100);
      el.assisttext.textContent =
        `${steer > 5 ? `volante ${steer}° ` : ''}${gas > 11 ? `acelerador −${gas}% ` : ''}${brake > 9 ? `freio −${brake}%` : ''}`.trim();
    }
    const side = Math.round(Math.abs(left - 0.5) * 100) + 50;
    el.weighttext.textContent = `Peso: ${Math.round(front * 100)}% na frente${side > 54 ? `, ${side}% ${left > 0.5 ? 'à esquerda' : 'à direita'}` : ''}`;
    const abs = Math.round(Math.abs(deg));
    write(el.angle, `${abs}°`);
    const verdict =
      s.speed < 2 || abs < 6
        ? 'Reto'
        : abs < BAND[0]
          ? 'Pouco'
          : abs <= BAND[1]
            ? 'Ângulo bom'
            : abs < 90
              ? 'Demais'
              : 'Rodou';
    write(el.verdict, verdict);
    const warning = s.speed >= 2 && abs > BAND[1];
    el.verdict.classList.toggle('warning', warning);
    el.verdict.classList.toggle('target', s.speed >= 2 && abs >= BAND[0] && !warning);
    write(el.speed, String(Math.round(msToKmh(s.speed))));
    write(el.gear, s.gear < 0 ? 'Ré' : `${s.gear}ª`);
    write(
      el.rpmtext,
      s.limiter ? '▲ Limite' : `${s.rpm > 6700 ? '▲ ' : ''}${Math.round(s.rpm / 50) * 50} rpm`,
    );
    el.rpmtext.classList.toggle('warning', s.limiter || s.rpm > 6700);
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i];
      const tile = el[`fill${i}`].parentElement!;
      if (tile.classList.contains('sliding') !== w.sliding && now - this.slidAt[i] > 300) {
        this.slidAt[i] = now;
        tile.classList.toggle('sliding', w.sliding);
      }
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

  /** Bloco do modo: lição, pontos e comparação. Só escreve quando muda. */
  private mode(view: ModeView, x: HudExtra): void {
    const { el } = this;
    const school = view.mode === 'escola';
    const demo = school && view.lesson.phase === 'demonstracao';
    this.root.classList.toggle('demo', demo);
    hide(el.mode, view.mode === 'livre');
    hide(el.points, view.mode !== 'desafio');
    hide(el.modemeter, !school || demo);
    hide(el.skip, !demo);
    if (view.mode === 'escola') {
      const { def, progress, feedback } = view.lesson;
      write(el.modetitle, demo ? `Demonstração: ${def.title}` : `Lição ${def.number}: ${def.title}`);
      write(el.modetext, feedback);
      const width = `${Math.round(progress * 100)}%`;
      if (el.modefill.style.width !== width) el.modefill.style.width = width;
    } else if (view.mode === 'desafio') {
      const { total, combo, multiplier, best, note } = view.score;
      write(el.modetitle, `Pontos · recorde ${whole.format(Math.floor(best))}`);
      write(el.total, whole.format(Math.floor(total)));
      write(
        el.combo,
        combo > 0 ? `+${whole.format(Math.floor(combo))} · combo x${nf2.format(multiplier)}` : '',
      );
      write(el.modetext, note);
    }
    hide(el.ab, x.ab === '');
    write(el.abtext, x.ab);
    const at = `${Math.round(Math.max(0, x.abAt) * 100)}%`;
    if (el.abfill.style.width !== at) el.abfill.style.width = at;
  }
}
const hide = (e: HTMLElement, v: boolean): void => {
  if (e.hidden !== v) e.hidden = v;
};
const written = new WeakMap<HTMLElement, string>();
const write = (e: HTMLElement, text: string): void => {
  if (written.get(e) === text) return;
  written.set(e, text);
  e.textContent = text;
};
