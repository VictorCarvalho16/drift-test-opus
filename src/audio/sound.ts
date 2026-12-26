import { clamp, type CarSnapshot, type Weather, type WheelState } from '../contracts';
import { loadSoundBank, type EngineLoop, type HitName, type SoundBank, type SurfaceName } from './bank';

interface Band {
  tone: BiquadFilterNode;
  gain: GainNode;
}

/** Laço gravado de pneu, com afinação e volume próprios. */
interface Voice {
  rate: AudioParam;
  gain: AudioParam;
}

interface Layer {
  loops: EngineLoop[];
  gains: GainNode[];
  weight: Float32Array;
}

export const SOUND_CREDITS =
  'Motor: gravação 496171, de editboy23 (CC0), e gravação 768641, de qopsinonstudios (CC BY 4.0, creativecommons.org/licenses/by/4.0), cortadas, filtradas e com ruído reduzido. Pneu: audible-edge e goose278 (CC0). Batidas: squareal, RyanKingArt e SamsterBirdies (CC0). Todas de freesound.org. Turbo, vento e mar são sintetizados.';

/** Quanto uma roda escorrega de forma audível, de 0 a 1,3. */
const slide = (w: WheelState): number =>
  clamp((w.peakUse - 0.9) / 1.5, 0, 1) * clamp(w.slipSpeed / 7, 0, 1) * clamp(w.load / 4000, 0, 1.3);

/** Quanto o reforço do começo do escorregamento dura (s). */
const ONSET = 0.35;

/**
 * Marca o instante em que um eixo que estava preso começa a escorregar: o canto do pneu entra mais
 * forte e depois assenta. Devolve o reforço, de 1 a 0.
 */
export class Onset {
  private held = 1;
  private left = 0;

  step(slip: number, dt: number): number {
    this.left = Math.max(0, this.left - dt);
    if (slip > 0.12 && this.held >= 0.4) this.left = ONSET;
    this.held = slip < 0.05 ? this.held + dt : 0;
    return this.left / ONSET;
  }
}

/**
 * Motor, pneu e batidas vêm de gravações reais; turbo, vento e mar são sintetizados.
 * Só começa após um gesto do jogador. O turbo é enfeite sonoro: a física não simula o atraso dele.
 */
export class CarSound {
  /** Trechos prontos; `null` até `prepare()` terminar. */
  bank: SoundBank | null = null;
  private clips = new Map<HitName, AudioBuffer>();
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private rpm!: ConstantSourceNode;
  private layers: Layer[] = [];
  private onBus!: GainNode;
  private offBus!: GainNode;
  private engineBus!: GainNode;
  private spool!: Band;
  private valve!: Band;
  private flutter!: GainNode;
  private crackle!: Band;
  private scrape!: Band;
  /** Pneus cantando: eixo dianteiro e traseiro. */
  private squeal: Voice[] = [];
  private water!: Voice;
  private sea!: Band;
  private wet = false;
  private readonly breaks = [new Onset(), new Onset()];
  private roar!: Band;
  private wind!: Band;
  private volume = 0.6;
  private boost = 0;
  private lastThrottle = 0;
  private lastTime = 0;
  private lastVent = -1;
  private overrun = 0;
  private nextPop = 0;
  private hits = 0;
  private lastHit = -1;

  /** Baixa e decodifica as gravações. Chamar durante o carregamento. */
  async prepare(): Promise<void> {
    this.bank ??= await loadSoundBank();
  }

  /** `offline` serve para gravar o som sem alto-falante. */
  start(offline?: BaseAudioContext): void {
    if (this.ctx) {
      if (this.ctx instanceof AudioContext) void this.ctx.resume();
      return;
    }
    if (!this.bank) return;
    const bank = this.bank;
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
    this.rpm.offset.value = 1000;
    const buffer = (samples: Float32Array): AudioBuffer => {
      const b = ctx.createBuffer(1, samples.length, bank.rate);
      b.getChannelData(0).set(samples);
      return b;
    };
    const play = (loop: EngineLoop, bus: GainNode): GainNode => {
      const source = ctx.createBufferSource();
      source.buffer = buffer(loop.samples);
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
    for (const [loops, bus] of [
      [bank.on, this.onBus],
      [bank.off, this.offBus],
    ] as const)
      this.layers.push({
        loops,
        gains: loops.map((l) => play(l, bus)),
        weight: new Float32Array(loops.length),
      });
    for (const [name, samples] of Object.entries(bank.hits)) this.clips.set(name as HitName, buffer(samples));
    this.rpm.start();

    const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = hiss;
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
    const surface = (name: SurfaceName, offset: number): Voice => {
      const source = ctx.createBufferSource();
      source.buffer = buffer(bank.surfaces[name]);
      source.loop = true;
      const g = gainNode(0, this.master);
      source.connect(g);
      // Começos diferentes: os dois eixos não cantam a mesma coisa ao mesmo tempo
      source.start(0, offset);
      return { rate: source.playbackRate, gain: g.gain };
    };
    this.squeal = [surface('squeal', 3), surface('squeal', 0)];
    this.water = surface('water', 0);
    this.roar = band('bandpass', 320, 0.8);
    this.wind = band('lowpass', 500, 0.5);
    this.sea = band('lowpass', 420, 0.3);
    this.crackle = band('bandpass', 260, 0.7);
    this.scrape = band('bandpass', 1400, 1.4);

    this.spool = band('bandpass', 2000, 5);
    // Ao soltar o acelerador, o ar volta pelo compressor em golpes
    this.flutter = gainNode(0.5, this.master);
    this.valve = band('bandpass', 1700, 0.9, this.flutter);
  }

  /** O navegador segura o som até um clique ou uma tecla; botão de controle pode não bastar. */
  get waiting(): boolean {
    return this.ctx instanceof AudioContext && this.ctx.state === 'suspended';
  }

  setVolume(v: number): void {
    this.volume = clamp(v, 0, 1);
  }

  /** Pista molhada troca o canto do pneu por barulho de água. */
  setWeather(weather: Weather): void {
    this.wet = weather === 'molhado';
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
    const rev = clamp((s.rpm - 900) / 6300, 0, 1);
    // Marcha lenta real nunca fica parada: oscila perto de 1%. É só som, o ponteiro e a física não mudam
    const sway =
      1 + 0.012 * clamp((1500 - s.rpm) / 500, 0, 1) * (Math.sin(t * 2.3) + 0.6 * Math.sin(t * 5.1));
    ease(this.rpm.offset, clamp(s.rpm, 700, 8200) * sway, 0.02);
    for (const l of this.layers) this.blend(l, s.rpm, t);
    ease(this.onBus.gain, throttle, 0.035);
    ease(this.offBus.gain, (1 - throttle) * 0.5, 0.05);
    ease(this.engineBus.gain, 0.36 + 0.34 * rev, 0.05);

    // Turbo: enche com carga e rotação, esvazia ao soltar
    const target = throttle * clamp((s.rpm - 1800) / 2600, 0, 1);
    this.boost += (target - this.boost) * (1 - Math.exp(-dt / (target > this.boost ? 0.45 : 0.22)));
    ease(this.spool.tone.frequency, 1500 + 2600 * this.boost, 0.05);
    ease(this.spool.gain.gain, 0.06 * this.boost ** 1.5, 0.05);

    const lifted = this.lastThrottle > 0.6 && s.input.throttle < 0.25;
    if (s.input.throttle > 0.6 || lifted) this.lastThrottle = s.input.throttle;
    if (lifted && active) {
      if (this.boost > 0.45 && t - this.lastVent > 0.5) this.vent(t, this.boost);
      this.overrun = s.rpm > 4200 ? 0.9 : 0;
    }
    if (s.input.throttle > 0.4) this.overrun = 0;
    this.overrun -= dt;
    if (this.overrun > 0 && active && t > this.nextPop) this.pop(t);

    const { wheels } = s;
    const front = Math.max(slide(wheels[0]), slide(wheels[1]));
    const rear = Math.max(slide(wheels[2]), slide(wheels[3]));
    const pace = clamp(s.speed / 25, 0, 1);
    const sing = this.wet ? 0.02 : 0.19;
    const [lostFront, lostRear] = [this.breaks[0].step(front, dt), this.breaks[1].step(rear, dt)];
    // O começo da perda de aderência entra acima do canto sustentado, mesmo com a roda ainda escorregando pouco
    ease(this.squeal[0].gain, front * sing * 0.7 + sing * 0.3 * lostFront, 0.02);
    ease(this.squeal[1].gain, rear * sing + sing * 0.45 * lostRear, 0.02);
    ease(this.squeal[0].rate, 0.9 + 0.2 * pace + 0.08 * front, 0.1);
    ease(this.squeal[1].rate, 0.76 + 0.2 * pace + 0.1 * rear, 0.1);
    const slip = Math.max(front, rear);
    const lost = Math.max(lostFront, lostRear);
    ease(this.water.gain, this.wet ? 0.11 * pace + 0.16 * slip * (0.3 + 0.7 * pace) + 0.12 * lost : 0, 0.04);
    ease(this.water.rate, 0.75 + 0.35 * pace, 0.1);
    ease(this.roar.gain.gain, slip * (this.wet ? 0.2 : 0.4) + clamp(s.speed / 60, 0, 0.35), 0.06);
    // Ondas: sobem e descem devagar, em dois ritmos que não coincidem
    ease(this.sea.gain.gain, 0.05 + 0.03 * Math.sin(t * 0.7) + 0.02 * Math.sin(t * 0.43 + 1), 0.3);
    ease(this.wind.gain.gain, clamp((s.speed / 50) ** 2, 0, 1) * 0.4, 0.2);

    // A lataria pula no muro: o raspão falha em vez de chiar contínuo
    const drag = clamp(s.body.scrape / 14, 0, 1);
    ease(this.scrape.gain.gain, drag > 0.05 ? drag * (0.5 + 0.9 * Math.random()) : 0, 0.025);
    ease(this.scrape.tone.frequency, 900 + 1300 * drag, 0.05);
    if (s.body.hits < this.hits) this.hits = 0;
    if (s.body.hits > this.hits && active) this.crash(t, s.body.hitSpeed, s.body.hitCone);
    this.hits = s.body.hits;
  }

  /** Mistura os dois trechos vizinhos da rotação atual. */
  private blend({ loops, gains, weight }: Layer, rpm: number, t: number): void {
    const last = loops.length - 1;
    const at = clamp(rpm, loops[0].rpm, loops[last].rpm);
    for (let i = 0; i <= last; i++) {
      const below = i > 0 ? (at - loops[i - 1].rpm) / (loops[i].rpm - loops[i - 1].rpm) : 1;
      const above = i < last ? (loops[i + 1].rpm - at) / (loops[i + 1].rpm - loops[i].rpm) : 1;
      const w = clamp(Math.min(below, above), 0, 1) ** 0.75;
      if (w === 0 && weight[i] === 0) continue;
      weight[i] = w;
      gains[i].gain.setTargetAtTime(w, t, 0.02);
    }
  }

  /** `speed` em m/s. Batida fraca é só lataria; a forte soma peso e estilhaço. */
  private crash(t: number, speed: number, cone: boolean): void {
    if (t - this.lastHit < 0.06) return;
    this.lastHit = t;
    if (cone) {
      this.shot('cone', t, 0.35 + 0.5 * clamp(speed / 20, 0, 1));
      return;
    }
    const force = clamp(speed / 14, 0, 1);
    this.shot('thump', t, 0.35 + 1.1 * force);
    this.shot(Math.random() < 0.5 ? 'metalA' : 'metalB', t, 0.25 + 0.75 * force);
    if (force > 0.25) this.shot('crash', t, 1.1 * force);
    if (force > 0.5) this.shot('debris', t + 0.09, 0.45 * force);
  }

  private shot(name: HitName, at: number, level: number): void {
    const source = this.ctx!.createBufferSource();
    source.buffer = this.clips.get(name)!;
    source.playbackRate.value = 0.9 + 0.2 * Math.random();
    const g = this.ctx!.createGain();
    g.gain.value = level;
    source.connect(g).connect(this.master);
    source.start(at);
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
    g.linearRampToValueAtTime(0.4 * boost, t + 0.02);
    g.setTargetAtTime(0, t + 0.12, 0.12);
    this.valve.tone.frequency.setValueAtTime(2200, t);
    this.valve.tone.frequency.setTargetAtTime(1100, t, 0.18);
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
