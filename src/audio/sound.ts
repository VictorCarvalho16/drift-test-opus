import { clamp, type CarSnapshot } from '../contracts';

/** Som sintetizado, sem arquivos: motor, pneu e vento. Só começa após um gesto do jogador. */
export class CarSound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engine: { osc: OscillatorNode; gain: GainNode; ratio: number; level: number }[] = [];
  private filter!: BiquadFilterNode;
  private engineGain!: GainNode;
  private roar!: GainNode;
  private squeal!: GainNode;
  private squealTone!: BiquadFilterNode;
  private wind!: GainNode;
  private volume = 0.6;

  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    const limiter = ctx.createDynamicsCompressor();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(ctx.destination);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 1.2;
    const drive = ctx.createWaveShaper();
    const shape = new Float32Array(257);
    for (let i = 0; i < 257; i++) shape[i] = Math.tanh(((i - 128) / 128) * 2.2);
    drive.curve = shape;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.filter.connect(drive).connect(this.engineGain).connect(this.master);
    // Quatro cilindros: 2 explosões por volta, com meia ordem para o ronco irregular
    const layers: [OscillatorType, number, number, number][] = [
      ['sawtooth', 2, 0.34, 0],
      ['square', 1, 0.2, 5],
      ['triangle', 0.5, 0.28, 0],
      ['sawtooth', 4, 0.12, -7],
    ];
    for (const [type, ratio, level, detune] of layers) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.detune.value = detune;
      const gain = ctx.createGain();
      gain.gain.value = level;
      osc.connect(gain).connect(this.filter);
      osc.start();
      this.engine.push({ osc, gain, ratio, level });
    }

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    noise.start();
    const band = (type: BiquadFilterType, freq: number, q: number): [BiquadFilterNode, GainNode] => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      noise.connect(f).connect(g).connect(this.master);
      return [f, g];
    };
    [this.squealTone, this.squeal] = band('bandpass', 900, 7);
    [, this.roar] = band('bandpass', 320, 0.8);
    [, this.wind] = band('lowpass', 500, 0.5);
  }

  setVolume(v: number): void {
    this.volume = clamp(v, 0, 1);
  }

  /** `active` falso silencia aos poucos (menu aberto). */
  update(s: CarSnapshot, active: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const ease = (p: AudioParam, v: number, tau = 0.03): void => void p.setTargetAtTime(v, t, tau);
    ease(this.master.gain, active ? this.volume * 0.7 : 0, 0.08);
    const hz = s.rpm / 60;
    for (const l of this.engine) ease(l.osc.frequency, Math.max(8, hz * l.ratio), 0.02);
    const load = s.limiter ? 0.35 : s.input.throttle;
    ease(this.filter.frequency, 260 + s.rpm * 0.22 + load * 1900, 0.04);
    ease(this.engineGain.gain, 0.1 + 0.2 * load + s.rpm / 60000);
    let slip = 0;
    for (const w of s.wheels) {
      const over =
        clamp((w.peakUse - 0.9) / 1.5, 0, 1) * clamp(w.slipSpeed / 7, 0, 1) * clamp(w.load / 4000, 0, 1.3);
      slip = Math.max(slip, over);
    }
    ease(this.squeal.gain, slip * 0.9, 0.05);
    ease(this.squealTone.frequency, 720 + 420 * clamp(s.speed / 25, 0, 1) + 160 * slip, 0.08);
    ease(this.roar.gain, slip * 0.55 + clamp(s.speed / 60, 0, 0.35), 0.06);
    ease(this.wind.gain, clamp((s.speed / 50) ** 2, 0, 1) * 0.4, 0.2);
  }
}
