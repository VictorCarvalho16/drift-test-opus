import * as v from 'valibot';
import { ASSIST_PRESETS, BASE_SETUP, parseSetup, type AssistConfig, type SetupParams } from '../contracts';
import type { Options } from '../ui';

const KEY = 'porto-jacui.v1';
export interface Saved {
  setup: SetupParams;
  previous: SetupParams | null;
  assists: AssistConfig;
  options: Options;
}
/** Em celular, começa na qualidade média. */
export const defaults = (touch = false): Saved => ({
  setup: { ...BASE_SETUP },
  previous: null,
  assists: { ...ASSIST_PRESETS.iniciante },
  options: { quality: touch ? 'medio' : 'alto', backend: 'webgpu', volume: 0.6, calm: false, hudScale: 100 },
});

const within = (lo: number, hi: number) =>
  v.pipe(
    v.number(),
    v.finite(),
    v.transform((x: number) => Math.min(hi, Math.max(lo, x))),
  );
const Schema = v.object({
  setup: v.unknown(),
  previous: v.unknown(),
  assists: v.strictObject({
    driftSteer: v.boolean(),
    spinControl: v.boolean(),
    angleLimit: v.boolean(),
    smoothing: v.boolean(),
    abs: v.boolean(),
    autoGear: v.boolean(),
  }),
  options: v.strictObject({
    quality: v.picklist(['alto', 'medio', 'baixo'] as const),
    backend: v.picklist(['webgpu', 'webgl'] as const),
    volume: within(0, 1),
    calm: v.boolean(),
    hudScale: within(80, 200),
  }),
});
const doc = (params: SetupParams): unknown => ({ schema: 2, name: 'Meu ajuste', params });

/** Lê o texto salvo. Qualquer problema volta ao padrão em vez de quebrar o jogo. */
export function decode(text: string | null, touch = false): Saved {
  const base = defaults(touch);
  if (!text) return base;
  try {
    const r = v.safeParse(Schema, JSON.parse(text));
    if (!r.success) return base;
    return {
      ...r.output,
      setup: parseSetup(r.output.setup)?.params ?? base.setup,
      previous: parseSetup(r.output.previous)?.params ?? null,
    };
  } catch {
    return base;
  }
}
export const encode = (s: Saved): string =>
  JSON.stringify({ ...s, setup: doc(s.setup), previous: s.previous && doc(s.previous) });

/** Tudo fica neste navegador. */
export function load(touch = false): Saved {
  try {
    return decode(localStorage.getItem(KEY), touch);
  } catch {
    return defaults(touch);
  }
}
export function save(s: Saved): void {
  try {
    localStorage.setItem(KEY, encode(s));
  } catch {
    // Navegação privada ou cota cheia: o jogo segue sem salvar
  }
}
