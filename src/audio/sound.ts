import { clamp, type CarSnapshot } from '../contracts';
import { LOOP_RATE, LOOP_RPMS, renderEngineLoop, type EngineLoop } from './engine-loops';

interface Band {
  tone: BiquadFilterNode;
  gain: GainNode;
}

/**
 * Som sintetizado, sem arquivos: motor 6 em linha com turbo, pneu e vento.
 * Só começa após um gesto do jogador. O turbo é enfeite sonoro: a física não simula o atraso dele.
 */
export class CarSound {
  private loops: { on: EngineLoop; off: EngineLoop }[] | null = null;
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private rpm!: ConstantSourceNode;
  private onGain: GainNode[] = [];
  private offGain: GainNode[] = [];
  private readonly weight = new Float32Array(LOOP_RPMS.length);
  private onBus!: GainNode;
  private offBus!: GainNode;
  private engineBus!: GainNode;
  private whistle!: OscillatorNode;
  private whistleGain!: GainNode;
  private spool!: Band;
  private valve!: Band;
  private flutter!: GainNode;
  private crackle!: Band;
  private squeal!: Band;
  private roar!: Band;
  private wind!: Band;
  private volume = 0.6;
  private boost = 0;
  private lastThrottle = 0;
  private lastTime = 0;
  private lastVent = -1;
  private overrun = 0;
  private nextPop = 0;

  /** Calcula os trechos do motor. Chamar durante o carregamento. */
  prepare(): void {
    this.loops ??= LOOP_RPMS.map((r) => ({ on: renderEngineLoop(r, 1), off: renderEngineLoop(r, 0) }));
  }

  /** `offline` serve para gravar o som sem alto-falante. */
  start(offline?: BaseAudioContext): void {
    if (this.ctx) {
      if (this.ctx instanceof AudioContext) void this.ctx.resume();
      return;
    }
    this.prepare();
    // No iPhone, sem isto a chave de silêncio também cala o jogo
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session && !offline) session.type = 'playback';
    const ctx = (this.ctx = offline ?? new AudioContext());
    const gainNode = (value: number, to: AudioNode): GainNode => {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(to);
      return g;
    };
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    this.master = gainNode(0, limiter);
    this.engineBus = gainNode(0, this.master);
    this.onBus = gainNode(0, this.engineBus);
    this.offBus = gainNode(1, this.engineBus);

    // Uma única fonte comanda a rotação de todos os trechos, que assim ficam em fase
    this.rpm = ctx.createConstantSource();
    this.rpm.offset.value = LOOP_RPMS[0];
    const play = (loop: EngineLoop, bus: GainNode): GainNode => {
      const buffer = ctx.createBuffer(1, loop.samples.length, LOOP_RATE);
      buffer.getChannelData(0).set(loop.samples);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = 0;
      const ratio = ctx.createGain();
      ratio.gain.value = 1 / loop.rpm;
      this.rpm.connect(ratio).connect(source.playbackRate);
      const g = gainNode(0, bus);
      source.connect(g);
      source.start();
      return g;
    };
    for (const { on, off } of this.loops!) {
      this.onGain.push(play(on, this.onBus));
      this.offGain.push(play(off, this.offBus));
    }
    this.rpm.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    noise.start();
    const band = (type: BiquadFilterType, freq: number, q: number, to: AudioNode = this.master): Band => {
      const tone = ctx.createBiquadFilter();
      tone.type = type;
      tone.frequency.value = freq;
      tone.Q.value = q;
      const gain = gainNode(0, to);
      noise.connect(tone).connect(gain);
      return { tone, gain };
    };
    this.squeal = band('bandpass', 900, 7);
    this.roar = band('bandpass', 320, 0.8);
    this.wind = band('lowpass', 500, 0.5);
    this.crackle = band('bandpass', 420, 0.7);

    this.whistleGain = gainNode(0, this.master);
    this.whistle = ctx.createOscillator();
    this.whistle.frequency.value = 2000;
    this.whistle.connect(this.whistleGain);
    this.whistle.start();
    this.spool = band('bandpass', 2000, 9);
    // Ao soltar o acelerador, o ar volta pelo compressor em golpes
    this.flutter = gainNode(0.5, this.master);
    this.valve = band('bandpass', 2400, 1.1, this.flutter);
  }

  setVolume(v: number): void {
    this.volume = clamp(v, 0, 1);
  }

  /** `active` falso silencia aos poucos (menu aberto). */
  update(s: CarSnapshot, active: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const dt = clamp(t - this.lastTime, 0, 0.1);
    this.lastTime = t;
    const ease = (p: AudioParam, v: number, tau = 0.03): void => void p.setTargetAtTime(v, t, tau);
    ease(this.master.gain, active ? this.volume * 0.8 : 0, 0.08);

    const throttle = s.limiter ? 0 : s.input.throttle;
    const rev = clamp((s.rpm - LOOP_RPMS[0]) / 6300, 0, 1);
    ease(this.rpm.offset, clamp(s.rpm, 700, 8200), 0.02);
    for (let i = 0; i < LOOP_RPMS.length; i++) {
      const below = i > 0 ? (s.rpm - LOOP_RPMS[i - 1]) / (LOOP_RPMS[i] - LOOP_RPMS[i - 1]) : 1;
      const above =
        i < LOOP_RPMS.length - 1 ? (LOOP_RPMS[i + 1] - s.rpm) / (LOOP_RPMS[i + 1] - LOOP_RPMS[i]) : 1;
      const w = clamp(Math.min(below, above), 0, 1);
      if (w === 0 && this.weight[i] === 0) continue;
      this.weight[i] = w;
      ease(this.onGain[i].gain, w, 0.02);
      ease(this.offGain[i].gain, w, 0.02);
    }
    ease(this.onBus.gain, throttle, 0.035);
    ease(this.offBus.gain, (1 - throttle) * 0.62, 0.05);
    ease(this.engineBus.gain, 0.55 + 0.6 * rev, 0.05);

    // Turbo: enche com carga e rotação, esvazia ao soltar
    const target = throttle * clamp((s.rpm - 1800) / 2600, 0, 1);
    this.boost += (target - this.boost) * (1 - Math.exp(-dt / (target > this.boost ? 0.45 : 0.22)));
    const shaft = 2300 + 5200 * this.boost;
    ease(this.whistle.frequency, shaft, 0.05);
    ease(this.whistleGain.gain, 0.024 * this.boost ** 1.5, 0.05);
    ease(this.spool.tone.frequency, shaft, 0.05);
    ease(this.spool.gain.gain, 0.2 * this.boost ** 1.5, 0.05);

    const lifted = this.lastThrottle > 0.6 && s.input.throttle < 0.25;
    if (s.input.throttle > 0.6 || lifted) this.lastThrottle = s.input.throttle;
    if (lifted && active) {
      if (this.boost > 0.45 && t - this.lastVent > 0.5) this.vent(t, this.boost);
      this.overrun = s.rpm > 4200 ? 0.9 : 0;
    }
    if (s.input.throttle > 0.4) this.overrun = 0;
    this.overrun -= dt;
    if (this.overrun > 0 && active && t > this.nextPop) this.pop(t);

    let slip = 0;
    for (const w of s.wheels) {
      const over =
        clamp((w.peakUse - 0.9) / 1.5, 0, 1) * clamp(w.slipSpeed / 7, 0, 1) * clamp(w.load / 4000, 0, 1.3);
      slip = Math.max(slip, over);
    }
    ease(this.squeal.gain.gain, slip * 0.75, 0.05);
    ease(this.squeal.tone.frequency, 720 + 420 * clamp(s.speed / 25, 0, 1) + 160 * slip, 0.08);
    ease(this.roar.gain.gain, slip * 0.45 + clamp(s.speed / 60, 0, 0.35), 0.06);
    ease(this.wind.gain.gain, clamp((s.speed / 50) ** 2, 0, 1) * 0.4, 0.2);
  }

  /** "Stututu": golpes de ar cada vez mais lentos e fracos. */
  private vent(t: number, boost: number): void {
    this.lastVent = t;
    const level = this.flutter.gain;
    level.cancelScheduledValues(t);
    let at = t + 0.02;
    for (let i = 0; i < 9; i++) {
      level.setValueAtTime(1, at);
      level.exponentialRampToValueAtTime(0.06, at + 0.026 + i * 0.002);
      at += 0.034 + i * 0.004;
    }
    const g = this.valve.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(0.75 * boost, t + 0.02);
    g.setTargetAtTime(0, t + 0.12, 0.12);
    this.valve.tone.frequency.setValueAtTime(3100, t);
    this.valve.tone.frequency.setTargetAtTime(1500, t, 0.18);
  }

  /** Estalo no escape logo depois de soltar o acelerador em giro alto. */
  private pop(t: number): void {
    this.nextPop = t + 0.05 + Math.random() * 0.16;
    const g = this.crackle.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.35 + Math.random() * 0.75, t);
    g.exponentialRampToValueAtTime(0.0001, t + 0.045);
  }
}
