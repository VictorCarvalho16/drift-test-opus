import * as v from 'valibot';
import {
  ASSIST_PRESETS,
  BASE_SETUP,
  parseSetup,
  type AssistConfig,
  type SetupDoc,
  type SetupParams,
  type Weather,
} from '../contracts';
import { LESSON_COUNT } from '../modes';
import { ACTIONS, DEFAULT_BINDINGS, STEER_DEADZONE, type Bindings } from '../input';
import type { LabLevel, Options } from '../ui';

/** A chave é a mesma da Fase 1. `version` dentro dos dados diz o formato; sem ela, é a versão 1. */
const KEY = 'porto-jacui.v1';
const VERSION = 2;
export const GARAGE_LIMIT = 30;

export interface Saved {
  setup: SetupParams;
  previous: SetupParams | null;
  assists: AssistConfig;
  options: Options;
  /** Ajustes guardados com nome. */
  garage: SetupDoc[];
  /** Lições concluídas. */
  school: number[];
  /** Recordes do Desafio, por área, clima e nível de ajuda. */
  best: Record<string, number>;
  bindings: Bindings;
  level: LabLevel;
  /** Onde o jogador estava. */
  place: { mode: 'livre' | 'desafio'; area: string; weather: Weather };
}
/** Em celular, começa na qualidade média. `calm` segue o pedido de menos movimento do aparelho. */
export const defaults = (touch = false, calm = false): Saved => ({
  setup: { ...BASE_SETUP },
  previous: null,
  assists: { ...ASSIST_PRESETS.iniciante },
  options: {
    quality: touch ? 'medio' : 'alto',
    smoke: 'auto',
    shadow: 'auto',
    sharpness: 'auto',
    backend: 'webgpu',
    volume: 0.6,
    calm,
    hudScale: 100,
    hudProfile: 'telemetria',
    inputPanel: 'perfil',
    showFps: false,
    showCar: true,
    lookAhead: 0,
    lean: true,
    impact: false,
    motionBlur: false,
    still: calm,
    steady: false,
    deadzone: STEER_DEADZONE,
    rumble: 0.7,
  },
  garage: [],
  school: [],
  best: {},
  bindings: { ...DEFAULT_BINDINGS },
  level: 'basico',
  place: { mode: 'livre', area: '', weather: 'seco' },
});

const within = (lo: number, hi: number) =>
  v.pipe(
    v.number(),
    v.finite(),
    v.transform((x: number) => Math.min(hi, Math.max(lo, x))),
  );
const Assists = v.object({
  driftSteer: v.boolean(),
  spinControl: v.boolean(),
  angleLimit: v.boolean(),
  smoothing: v.boolean(),
  abs: v.boolean(),
  autoGear: v.boolean(),
});
const Detail = v.optional(v.picklist(['auto', 'alta', 'media', 'baixa', 'desligada'] as const), 'auto');
const OptionsSchema = v.object({
  quality: v.picklist(['alto', 'medio', 'baixo'] as const),
  smoke: Detail,
  shadow: Detail,
  sharpness: v.optional(v.picklist(['auto', 'nativa', 'alta', 'maxima'] as const), 'auto'),
  backend: v.picklist(['webgpu', 'webgl'] as const),
  volume: within(0, 1),
  calm: v.boolean(),
  hudScale: within(80, 200),
  // Versão 2
  still: v.optional(v.boolean(), false),
  steady: v.optional(v.boolean(), false),
  deadzone: v.optional(within(0, 0.3), STEER_DEADZONE),
  rumble: v.optional(within(0, 1), 0.7),
  lookAhead: v.optional(within(0, 1), 0),
  lean: v.optional(v.boolean(), true),
  impact: v.optional(v.boolean(), false),
  motionBlur: v.optional(v.boolean(), false),
  hudProfile: v.optional(v.picklist(['imersivo', 'padrao', 'telemetria'] as const), 'telemetria'),
  inputPanel: v.optional(v.picklist(['perfil', 'sempre', 'nunca'] as const), 'perfil'),
  showFps: v.optional(v.boolean(), false),
  showCar: v.optional(v.boolean(), true),
});
const Codes = v.pipe(v.array(v.pipe(v.string(), v.maxLength(30))), v.maxLength(2));
const Place = v.object({
  mode: v.picklist(['livre', 'desafio'] as const),
  area: v.pipe(v.string(), v.maxLength(60)),
  weather: v.picklist(['seco', 'molhado'] as const),
});

const doc = (params: SetupParams, name = 'Meu ajuste'): SetupDoc => ({ schema: 3, name, params });

function readBindings(data: unknown, base: Bindings): Bindings {
  const raw = typeof data === 'object' && data ? (data as Record<string, unknown>) : {};
  const out = { ...base };
  const used = new Set<string>();
  for (const a of ACTIONS) {
    const r = v.safeParse(Codes, raw[a]);
    const codes = r.success ? r.output : base[a];
    // Uma tecla, uma ação
    out[a] = codes.filter((c) => !used.has(c));
    for (const c of out[a]) used.add(c);
  }
  if (!out.pause.includes('Escape')) out.pause = [...out.pause.slice(0, 1), 'Escape'];
  return out;
}

/** Lê o texto salvo. Cada parte vale sozinha: a que tiver problema volta ao padrão, e as outras ficam. */
export function decode(text: string | null, touch = false, calm = false): Saved {
  const base = defaults(touch, calm);
  let d: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text ?? 'null');
    if (typeof parsed !== 'object' || !parsed || Array.isArray(parsed)) return base;
    d = parsed as Record<string, unknown>;
  } catch {
    return base;
  }
  const pick = <T>(schema: v.GenericSchema<unknown, T>, data: unknown, other: T): T => {
    const r = v.safeParse(schema, data);
    return r.success ? r.output : other;
  };
  return {
    setup: parseSetup(d.setup)?.params ?? base.setup,
    previous: parseSetup(d.previous)?.params ?? null,
    assists: pick(Assists, d.assists, base.assists),
    options: pick(OptionsSchema, d.options, base.options),
    garage: (Array.isArray(d.garage) ? d.garage : [])
      .map((x) => parseSetup(x))
      .filter((x) => x !== null)
      .slice(0, GARAGE_LIMIT),
    school: [
      ...new Set(
        pick(v.array(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(LESSON_COUNT))), d.school, []),
      ),
    ],
    best: pick(v.record(v.string(), within(0, 1e9)), d.best, {}),
    bindings: readBindings(d.bindings, base.bindings),
    level: pick(v.picklist(['basico', 'avancado', 'salvos'] as const), d.level, base.level),
    place: pick(Place, d.place, base.place),
  };
}
export const encode = (s: Saved): string =>
  JSON.stringify({
    ...s,
    version: VERSION,
    setup: doc(s.setup),
    previous: s.previous && doc(s.previous),
  });

/** Tudo fica neste navegador. */
export function load(touch = false, calm = false): Saved {
  try {
    return decode(localStorage.getItem(KEY), touch, calm);
  } catch {
    return defaults(touch, calm);
  }
}
function sameParams(a?: SetupParams | null, b?: SetupParams | null): boolean {
  if (!a || !b) return a === b;
  return (Object.keys(BASE_SETUP) as (keyof SetupParams)[]).every((key) => a[key] === b[key]);
}

/** Aplica apenas edições locais. Uma exclusão em outra aba não deve ser desfeita por uma cópia antiga. */
function mergeGarage(base: SetupDoc[], local: SetupDoc[], latest: SetupDoc[]): SetupDoc[] | null {
  const byName = (list: SetupDoc[]) => new Map(list.map((doc) => [doc.name, doc]));
  const before = byName(base);
  const after = byName(local);
  const result = byName(latest);
  for (const name of new Set([...before.keys(), ...after.keys()])) {
    const old = before.get(name);
    const next = after.get(name);
    const current = result.get(name);
    if (sameParams(old?.params, next?.params) || sameParams(current?.params, next?.params)) continue;
    if (!sameParams(old?.params, current?.params)) return null;
    result.delete(name);
    if (next) result.set(name, next);
  }
  return result.size <= GARAGE_LIMIT ? [...result.values()] : null;
}

export type SaveResult = 'saved' | 'conflict' | 'failed';

/** Uma instância por aba. A referência é o último estado local gravado, não o perfil das outras abas. */
export class ProfileStore {
  private base: Saved;

  constructor(initial: Saved) {
    this.base = structuredClone(initial);
  }

  async save(state: Saved): Promise<SaveResult> {
    // O jogador pode continuar mexendo nos controles enquanto outra aba grava.
    const originalGarage = state.garage;
    const local = structuredClone(state);
    const write = (): SaveResult => {
      const text = localStorage.getItem(KEY);
      const latest = text === null ? structuredClone(this.base) : decode(text);
      const base = this.base;
      if (!sameParams(local.setup, base.setup) || !sameParams(local.previous, base.previous)) {
        latest.setup = local.setup;
        latest.previous = local.previous;
      }
      for (const key of ['bindings', 'level', 'place'] as const) {
        if (JSON.stringify(local[key]) !== JSON.stringify(base[key]))
          Object.assign(latest, { [key]: local[key] });
      }
      for (const group of ['options', 'assists'] as const) {
        for (const [key, value] of Object.entries(local[group])) {
          if (Reflect.get(base[group], key) !== value) Object.assign(latest[group], { [key]: value });
        }
      }
      latest.school = [...new Set([...latest.school, ...local.school])];
      for (const [key, score] of Object.entries(local.best))
        latest.best[key] = Math.max(latest.best[key] ?? 0, score);

      const garage = mergeGarage(base.garage, local.garage, latest.garage);
      if (garage) latest.garage = garage;
      localStorage.setItem(KEY, encode(latest));
      // Se houve conflito, a próxima edição deve partir da versão que sobreviveu.
      if (!garage && state.garage === originalGarage) {
        state.garage = latest.garage;
        local.garage = structuredClone(latest.garage);
      }
      this.base = local;
      return garage ? 'saved' : 'conflict';
    };
    try {
      // Enfile a leitura e a escrita juntas. Em origens sem Web Locks ainda relê antes de gravar.
      return globalThis.navigator?.locks ? await navigator.locks.request(KEY, write) : write();
    } catch {
      return 'failed';
    }
  }
}

export type Imported = { ok: true; doc: SetupDoc; clamped: number } | { ok: false; message: string };
/** Lê um ajuste colado ou de arquivo. Nada muda quando o texto não serve. */
export function importSetup(text: string): Imported {
  const bad = (why: string): Imported => ({ ok: false, message: `${why} Nada mudou no seu carro.` });
  if (!text.trim()) return bad('Cole o texto do ajuste primeiro.');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return bad('Este texto não é um ajuste do jogo: ele está incompleto ou tem outro formato.');
  }
  const read = parseSetup(data);
  if (!read) return bad('Este arquivo não é um ajuste válido: falta um item, ou um valor está errado.');
  const given = (data as { params: Record<string, unknown> }).params;
  const clamped = Object.entries(read.params).filter(([k, x]) => k in given && given[k] !== x).length;
  return { ok: true, doc: { ...read, name: read.name.trim() || 'Ajuste importado' }, clamped };
}
export const exportSetup = (name: string, params: SetupParams): string =>
  JSON.stringify(doc(params, name), null, 1);
