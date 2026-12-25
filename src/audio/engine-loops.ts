/**
 * Motor de 6 cilindros em linha com turbo, calculado explosão por explosão.
 * Função pura: gera trechos que se repetem sem emenda, em rotação fixa.
 */
export const LOOP_RPMS = [900, 1500, 2300, 3200, 4200, 5300, 6400, 7500] as const;
export const LOOP_RATE = 44100;

/** Desvio fixo de cada cilindro, na ordem de queima 1-5-3-6-2-4. */
const CYLINDER_GAIN = [1, 0.93, 1.04, 0.9, 0.98, 0.95];
/** As queimas alternam entre os coletores 1-2-3 e 4-5-6, com caminhos de tamanho diferente (s). */
const MANIFOLD_DELAY = [0, 0.00022];
const MANIFOLD_GAIN = [1, 0.9];

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Filter = (x: number) => number;

function onePole(freq: number): Filter {
  const k = 1 - Math.exp((-2 * Math.PI * freq) / LOOP_RATE);
  let y = 0;
  return (x) => (y += k * (x - y));
}

function highPass(freq: number): Filter {
  const low = onePole(freq);
  return (x) => x - low(x);
}

function peak(freq: number, q: number, db: number): Filter {
  const a = 10 ** (db / 40);
  const w = (2 * Math.PI * freq) / LOOP_RATE;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha / a;
  const b0 = (1 + alpha * a) / a0;
  const b1 = (-2 * Math.cos(w)) / a0;
  const b2 = (1 - alpha * a) / a0;
  const a2 = (1 - alpha / a) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    return (y1 = y);
  };
}

/** Tubo fechado no motor e aberto na ponta: a onda volta invertida. */
function pipe(length: number, reflection: number, damping: number): Filter {
  const line = new Float32Array(Math.round(((2 * length) / 480) * LOOP_RATE));
  const loss = onePole(damping);
  let i = 0;
  return (x) => {
    const y = x - reflection * loss(line[i]);
    line[i] = y;
    i = (i + 1) % line.length;
    return y;
  };
}

export interface EngineLoop {
  rpm: number;
  samples: Float32Array;
}

/** `load` 1 = acelerador no fundo; 0 = pé fora. */
export function renderEngineLoop(rpm: number, load: number): EngineLoop {
  const cycles = Math.max(6, Math.round((1.3 * rpm) / 120));
  const n = Math.round(((cycles * 120) / rpm) * LOOP_RATE);
  const cycle = n / cycles;
  const rand = random(Math.round(rpm) * 2 + (load > 0.5 ? 1 : 0));
  const src = new Float32Array(n);
  const rise = (load > 0.5 ? 0.00016 : 0.0005) * LOOP_RATE;
  // A abertura da válvula dura cerca de um terço de volta
  const decay = cycle * (load > 0.5 ? 0.045 : 0.06);
  const jitter = rpm < 1300 ? 0.16 : load > 0.5 ? 0.05 : 0.12;
  const hiss = load > 0.5 ? 0.3 : 0.16;
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < 6; k++) {
      const bank = k % 2;
      const at = (c + k / 6) * cycle + MANIFOLD_DELAY[bank] * LOOP_RATE;
      const amp = CYLINDER_GAIN[k] * MANIFOLD_GAIN[bank] * (1 + jitter * (rand() * 2 - 1));
      const first = Math.ceil(at);
      const span = Math.ceil(decay * 7);
      for (let i = 0; i < span; i++) {
        const x = first + i - at;
        const p = (1 - Math.exp(-x / rise)) * Math.exp(-x / decay);
        src[(first + i) % n] += amp * p * (1 + hiss * (rand() * 2 - 1));
      }
    }
  }
  const chain: Filter[] = [
    highPass(30),
    pipe(2.7, 0.46, 900),
    pipe(0.55, 0.3, 2600),
    peak(190, 0.9, load > 0.5 ? 3 : 4),
    peak(620, 1, load > 0.5 ? 6 : 1),
    peak(2100, 0.9, load > 0.5 ? 10 : 0),
    onePole(load > 0.5 ? 4200 + rpm * 0.4 : 1100 + rpm * 0.16),
    onePole(load > 0.5 ? 7500 : 2600),
  ];
  const out = new Float32Array(n);
  // Primeira volta só enche os filtros; na segunda o fim já emenda no começo
  let energy = 0;
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < n; i++) {
      let x = src[i];
      for (const f of chain) x = f(x);
      out[i] = x;
      if (pass) energy += x * x;
    }
  const drive = (load > 0.5 ? 1.15 : 0.6) / Math.sqrt(energy / n);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += out[i] = Math.tanh(out[i] * drive);
  const mean = sum / n;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += (out[i] -= mean) ** 2;
  const level = 0.24 / Math.sqrt(rms / n);
  for (let i = 0; i < n; i++) out[i] *= level;
  return { rpm: (cycles * 120 * LOOP_RATE) / n, samples: out };
}
