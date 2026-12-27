import * as v from 'valibot';

export type DiffType = 'open' | 'lsd' | 'welded';
/** 0 original (força imediata), 1 médio, 2 grande. */
export type TurboSize = 0 | 1 | 2;
/** Todos os parâmetros do briefing. A interface só mostra um controle quando a física dele tem teste causal. */
export interface SetupParams {
  /** Potência máxima, com o turbo cheio. */
  powerCv: number;
  turbo: TurboSize;
  massKg: number;
  /** Fração do peso na frente. */
  frontWeight: number;
  camberFrontDeg: number;
  camberRearDeg: number;
  casterDeg: number;
  /** Convergência por roda: positivo = pontas para dentro. */
  toeFrontDeg: number;
  toeRearDeg: number;
  steerLockDeg: number;
  ackermann: number;
  /** Pressão a frio (psi). */
  pressureFront: number;
  pressureRear: number;
  compoundFront: 1 | 2 | 3;
  compoundRear: 1 | 2 | 3;
  springFront: number;
  springRear: number;
  bumpZeta: number;
  reboundZeta: number;
  arbFront: number;
  arbRear: number;
  /** Altura livre do solo (mm). */
  rideHeightMm: number;
  diff: DiffType;
  finalDrive: number;
  /** Cada marcha em relação à original: 1 = igual, maior = mais curta. */
  gear1: number;
  gear2: number;
  gear3: number;
  gear4: number;
  gear5: number;
  brakeBias: number;
  handbrakeTorque: number;
}
export type ParamId = keyof SetupParams;
export interface SetupDoc {
  schema: 3;
  name: string;
  params: SetupParams;
}

/** Faixas de docs/discovery/setup-and-teaching.md, seção 1.1. */
export const RANGES = {
  powerCv: [150, 600],
  massKg: [1000, 1600],
  frontWeight: [0.45, 0.6],
  camberFrontDeg: [-8, 0],
  camberRearDeg: [-3, 0.5],
  casterDeg: [3, 12],
  toeFrontDeg: [-0.5, 0.5],
  toeRearDeg: [-0.2, 0.5],
  steerLockDeg: [35, 65],
  ackermann: [0, 1],
  pressureFront: [18, 45],
  pressureRear: [18, 45],
  springFront: [30, 130],
  springRear: [25, 120],
  bumpZeta: [0.2, 1],
  reboundZeta: [0.3, 1.5],
  arbFront: [0, 800],
  arbRear: [0, 800],
  rideHeightMm: [90, 150],
  finalDrive: [3.3, 4.9],
  gear1: [0.85, 1.15],
  gear2: [0.85, 1.15],
  gear3: [0.85, 1.15],
  gear4: [0.85, 1.15],
  gear5: [0.85, 1.15],
  brakeBias: [0.5, 0.8],
  handbrakeTorque: [800, 3500],
} as const satisfies Partial<Record<ParamId, readonly [number, number]>>;

/** Preset "Equilibrado". */
export const BASE_SETUP: SetupParams = {
  powerCv: 270,
  turbo: 0,
  massKg: 1280,
  frontWeight: 0.53,
  camberFrontDeg: -4,
  camberRearDeg: -0.75,
  casterDeg: 6.5,
  toeFrontDeg: -0.1,
  toeRearDeg: 0.12,
  steerLockDeg: 50,
  ackermann: 0.4,
  pressureFront: 30,
  pressureRear: 32,
  compoundFront: 2,
  compoundRear: 2,
  springFront: 75,
  springRear: 55,
  bumpZeta: 0.45,
  reboundZeta: 0.8,
  arbFront: 260,
  arbRear: 190,
  rideHeightMm: 120,
  diff: 'lsd',
  finalDrive: 4.1,
  gear1: 1,
  gear2: 1,
  gear3: 1,
  gear4: 1,
  gear5: 1,
  brakeBias: 0.7,
  handbrakeTorque: 2400,
};

const ranged = (id: keyof typeof RANGES) =>
  v.pipe(
    v.number(),
    v.finite(),
    v.transform((x: number) => Math.min(RANGES[id][1], Math.max(RANGES[id][0], x))),
  );
const compound = v.picklist([1, 2, 3] as const);

const ParamsSchema = v.strictObject({
  powerCv: ranged('powerCv'),
  turbo: v.picklist([0, 1, 2] as const),
  massKg: ranged('massKg'),
  frontWeight: ranged('frontWeight'),
  camberFrontDeg: ranged('camberFrontDeg'),
  camberRearDeg: ranged('camberRearDeg'),
  casterDeg: ranged('casterDeg'),
  toeFrontDeg: ranged('toeFrontDeg'),
  toeRearDeg: ranged('toeRearDeg'),
  steerLockDeg: ranged('steerLockDeg'),
  ackermann: ranged('ackermann'),
  pressureFront: ranged('pressureFront'),
  pressureRear: ranged('pressureRear'),
  compoundFront: compound,
  compoundRear: compound,
  springFront: ranged('springFront'),
  springRear: ranged('springRear'),
  bumpZeta: ranged('bumpZeta'),
  reboundZeta: ranged('reboundZeta'),
  arbFront: ranged('arbFront'),
  arbRear: ranged('arbRear'),
  rideHeightMm: ranged('rideHeightMm'),
  diff: v.picklist(['open', 'lsd', 'welded'] as const),
  finalDrive: ranged('finalDrive'),
  gear1: ranged('gear1'),
  gear2: ranged('gear2'),
  gear3: ranged('gear3'),
  gear4: ranged('gear4'),
  gear5: ranged('gear5'),
  brakeBias: ranged('brakeBias'),
  handbrakeTorque: ranged('handbrakeTorque'),
});
const DocSchema = v.strictObject({
  schema: v.literal(3),
  name: v.pipe(v.string(), v.maxLength(60)),
  params: ParamsSchema,
});

/** Versão 1 (Fase 1) não tinha estes parâmetros: entram com o valor de fábrica. */
const ADDED_IN_2 = [
  'toeFrontDeg',
  'toeRearDeg',
  'pressureFront',
  'pressureRear',
  'rideHeightMm',
  'gear1',
  'gear2',
  'gear3',
  'gear4',
  'gear5',
] as const satisfies ParamId[];
/** Até a versão 2, o turbo era só som: entra o original, que dirige igual. */
const ADDED_IN_3 = ['turbo'] as const satisfies ParamId[];
function migrate(data: unknown): unknown {
  const doc = data as { schema?: unknown; params?: unknown } | null;
  if (typeof doc !== 'object' || !doc || typeof doc.params !== 'object') return data;
  if (doc.schema !== 1 && doc.schema !== 2) return data;
  const ids: readonly ParamId[] = doc.schema === 1 ? [...ADDED_IN_2, ...ADDED_IN_3] : ADDED_IN_3;
  const added = Object.fromEntries(ids.map((id) => [id, BASE_SETUP[id]]));
  return { ...doc, schema: 3, params: { ...added, ...doc.params } };
}

/** Valida um documento vindo de fora e limita os números à faixa. Devolve `null` se o formato for inválido. */
export function parseSetup(data: unknown): SetupDoc | null {
  const r = v.safeParse(DocSchema, migrate(data));
  return r.success ? r.output : null;
}
