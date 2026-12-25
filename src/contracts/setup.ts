import * as v from 'valibot';

export type DiffType = 'open' | 'lsd' | 'welded';
/**
 * Parâmetros que a simulação da Fase 1 realmente usa. Toe, pressão, altura e marchas individuais
 * entram na Fase 2 junto com a física deles, para não existir controle sem efeito.
 */
export interface SetupParams {
  powerCv: number;
  massKg: number;
  /** Fração do peso na frente. */
  frontWeight: number;
  camberFrontDeg: number;
  camberRearDeg: number;
  casterDeg: number;
  steerLockDeg: number;
  ackermann: number;
  compoundFront: 1 | 2 | 3;
  compoundRear: 1 | 2 | 3;
  springFront: number;
  springRear: number;
  bumpZeta: number;
  reboundZeta: number;
  arbFront: number;
  arbRear: number;
  diff: DiffType;
  finalDrive: number;
  brakeBias: number;
  handbrakeTorque: number;
}
export type ParamId = keyof SetupParams;
export interface SetupDoc {
  schema: 1;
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
  steerLockDeg: [35, 65],
  ackermann: [0, 1],
  springFront: [30, 130],
  springRear: [25, 120],
  bumpZeta: [0.2, 1],
  reboundZeta: [0.3, 1.5],
  arbFront: [0, 800],
  arbRear: [0, 800],
  finalDrive: [3.3, 4.9],
  brakeBias: [0.5, 0.8],
  handbrakeTorque: [800, 3500],
} as const satisfies Partial<Record<ParamId, readonly [number, number]>>;

/** Preset "Equilibrado". */
export const BASE_SETUP: SetupParams = {
  powerCv: 270,
  massKg: 1280,
  frontWeight: 0.53,
  camberFrontDeg: -4,
  camberRearDeg: -0.75,
  casterDeg: 6.5,
  steerLockDeg: 50,
  ackermann: 0.4,
  compoundFront: 2,
  compoundRear: 2,
  springFront: 75,
  springRear: 55,
  bumpZeta: 0.45,
  reboundZeta: 0.8,
  arbFront: 260,
  arbRear: 190,
  diff: 'lsd',
  finalDrive: 4.1,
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
  massKg: ranged('massKg'),
  frontWeight: ranged('frontWeight'),
  camberFrontDeg: ranged('camberFrontDeg'),
  camberRearDeg: ranged('camberRearDeg'),
  casterDeg: ranged('casterDeg'),
  steerLockDeg: ranged('steerLockDeg'),
  ackermann: ranged('ackermann'),
  compoundFront: compound,
  compoundRear: compound,
  springFront: ranged('springFront'),
  springRear: ranged('springRear'),
  bumpZeta: ranged('bumpZeta'),
  reboundZeta: ranged('reboundZeta'),
  arbFront: ranged('arbFront'),
  arbRear: ranged('arbRear'),
  diff: v.picklist(['open', 'lsd', 'welded'] as const),
  finalDrive: ranged('finalDrive'),
  brakeBias: ranged('brakeBias'),
  handbrakeTorque: ranged('handbrakeTorque'),
});
const DocSchema = v.strictObject({
  schema: v.literal(1),
  name: v.pipe(v.string(), v.maxLength(60)),
  params: ParamsSchema,
});

/** Valida um documento vindo de fora e limita os números à faixa. Devolve `null` se o formato for inválido. */
export function parseSetup(data: unknown): SetupDoc | null {
  const r = v.safeParse(DocSchema, data);
  return r.success ? r.output : null;
}
