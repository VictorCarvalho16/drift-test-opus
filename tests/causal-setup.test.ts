import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { BASE_SETUP, type ParamId } from '../src/contracts';
import { initPhysics } from './helpers/drive';
import {
  brakeRamp,
  circle,
  coast,
  driftCircle,
  freeSteer,
  handbrakeTurn,
  inGear,
  launch,
  liftInCorner,
  punch,
  recoverable,
  rollKick,
  stepSteer,
  throttleToSlide,
  wheelAngleGap,
  type Try,
} from './helpers/maneuvers';

/**
 * Um parâmetro por vez, mesmas entradas, nenhuma assistência (docs/discovery/setup-and-teaching.md, 1.3).
 * Ruído: metade da variação da métrica quando a velocidade inicial muda ±1%.
 */
beforeAll(initPhysics);

type Shape = 'sobe' | 'cai' | { pico: number } | { vale: number };
interface Row {
  id: ParamId;
  metric: string;
  run: (t: Try) => number;
  levels: readonly number[];
  shape: Shape;
  /** Condição fixa, igual em todos os degraus. */
  fixed?: Try;
}
const wet: Try = { weather: 'molhado' };
const gear = (n: 1 | 2 | 3 | 4 | 5, kmh: number): Row => ({
  id: `gear${n}`,
  metric: `giro a ${kmh} km/h em ${n}ª (rpm)`,
  run: (t) => inGear(t, n, kmh).rpm,
  levels: [0.85, 0.95, 1.05, 1.15],
  shape: 'sobe',
});

const rows: Row[] = [
  {
    id: 'powerCv',
    metric: 'T3 acelerador que solta a traseira',
    run: throttleToSlide,
    levels: [270, 350, 450, 600],
    shape: 'cai',
  },
  {
    id: 'turbo',
    metric: 'T12 velocidade ganha em 1 s de pé embaixo, em 3ª a 70 km/h (km/h)',
    run: punch,
    levels: [0, 1, 2],
    shape: 'cai',
  },
  {
    id: 'massKg',
    metric: 'T4 potência na roda (cv)',
    run: (t) => driftCircle(t).powerCv,
    levels: [1000, 1200, 1400, 1600],
    shape: 'sobe',
  },
  {
    id: 'frontWeight',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [0.45, 0.5, 0.55, 0.6],
    shape: 'sobe',
  },
  {
    id: 'camberFrontDeg',
    metric: 'T4 aderência que o camber deixa na dianteira carregada',
    run: (t) => driftCircle(t).camberFactor,
    levels: [0, -2, -4, -6, -8],
    shape: { pico: 3 },
  },
  {
    id: 'camberFrontDeg',
    metric: 'T1 aceleração lateral máxima (g)',
    run: (t) => circle(t).maxG,
    levels: [0, -2, -4, -6, -8],
    shape: { pico: 1 },
  },
  {
    id: 'camberRearDeg',
    metric: 'T5 até 60 km/h (s)',
    run: launch,
    levels: [0.5, -0.75, -2, -3],
    shape: 'sobe',
  },
  {
    id: 'casterDeg',
    metric: 'T9 direção solta até alinhar (s)',
    run: freeSteer,
    levels: [3, 6.5, 9, 12],
    shape: 'cai',
  },
  {
    id: 'toeFrontDeg',
    metric: 'T2 com 2° na roda: tempo até 90% do giro (s)',
    run: (t) => stepSteer(t, 2).yaw90,
    levels: [-0.5, -0.25, 0, 0.25, 0.5],
    shape: 'sobe',
  },
  {
    id: 'toeFrontDeg',
    metric: 'reta a 40 km/h, desembreado: perda em 4 s (km/h)',
    run: coast,
    levels: [-0.5, -0.25, 0, 0.25, 0.5],
    shape: { vale: 2 },
  },
  {
    id: 'toeRearDeg',
    metric: 'alívio em curva a 0,76 g: ângulo máximo (°)',
    run: (t) => liftInCorner(t).peakAngle,
    levels: [-0.2, 0, 0.12, 0.3, 0.5],
    shape: 'cai',
  },
  {
    id: 'toeRearDeg',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [-0.2, 0, 0.12, 0.3, 0.5],
    shape: 'sobe',
  },
  {
    id: 'steerLockDeg',
    metric: 'T4 maior ângulo recuperado (°)',
    run: recoverable,
    levels: [35, 40, 45, 50],
    shape: 'sobe',
  },
  {
    id: 'ackermann',
    metric: 'T10 diferença entre as rodas da frente (°)',
    run: wheelAngleGap,
    levels: [0, 0.4, 0.7, 1],
    shape: 'sobe',
  },
  {
    id: 'ackermann',
    metric: 'T4 velocidade do drift (km/h)',
    run: (t) => driftCircle(t).speed,
    levels: [0, 0.4, 0.7, 1],
    shape: 'cai',
  },
  {
    id: 'pressureFront',
    metric: 'T1 aceleração lateral máxima (g)',
    run: (t) => circle(t).maxG,
    levels: [18, 25, 32, 38, 45],
    shape: { pico: 2 },
  },
  {
    id: 'pressureFront',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [28, 32, 38, 45],
    shape: 'sobe',
  },
  {
    id: 'pressureRear',
    metric: 'T5 até 60 km/h (s)',
    run: launch,
    levels: [18, 25, 32, 38, 45],
    shape: { vale: 2 },
  },
  {
    id: 'pressureRear',
    metric: 'T3 acelerador que solta a traseira',
    run: throttleToSlide,
    levels: [32, 36, 40, 45],
    shape: 'cai',
  },
  {
    id: 'compoundFront',
    metric: 'T1 aceleração lateral máxima (g)',
    run: (t) => circle(t).maxG,
    levels: [1, 2, 3],
    shape: 'sobe',
  },
  {
    id: 'compoundFront',
    metric: 'no molhado, T1 aceleração lateral máxima (g)',
    run: (t) => circle(t).maxG,
    levels: [1, 2, 3],
    shape: 'cai',
    fixed: wet,
  },
  {
    id: 'compoundRear',
    metric: 'com semi-slick na frente, T4 potência na roda (cv)',
    run: (t) => driftCircle(t).powerCv,
    levels: [1, 2, 3],
    shape: 'sobe',
    fixed: { p: { compoundFront: 3 } },
  },
  {
    id: 'compoundRear',
    metric: 'no molhado, T3 acelerador que solta a traseira',
    run: throttleToSlide,
    levels: [1, 2, 3],
    shape: 'cai',
    fixed: wet,
  },
  {
    id: 'springFront',
    metric: 'tempo até o pico da rolagem depois de um empurrão (s)',
    run: rollKick,
    levels: [30, 60, 95, 130],
    shape: 'cai',
  },
  {
    id: 'springFront',
    metric: 'T2 rolagem por g (°)',
    run: (t) => stepSteer(t).rollPerG,
    levels: [30, 60, 95, 130],
    shape: 'cai',
  },
  {
    id: 'springFront',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [30, 60, 95, 130],
    shape: 'sobe',
  },
  {
    id: 'springRear',
    metric: 'tempo até o pico da rolagem depois de um empurrão (s)',
    run: rollKick,
    levels: [25, 55, 90, 120],
    shape: 'cai',
  },
  {
    id: 'springRear',
    metric: 'T2 rolagem por g (°)',
    run: (t) => stepSteer(t).rollPerG,
    levels: [25, 55, 90, 120],
    shape: 'cai',
  },
  {
    id: 'springRear',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [25, 55, 90, 120],
    shape: 'cai',
  },
  {
    id: 'bumpZeta',
    metric: 'T2 tempo até 90% da transferência (s)',
    run: (t) => stepSteer(t).transfer90,
    levels: [0.2, 0.45, 0.7, 1],
    shape: 'sobe',
  },
  {
    id: 'reboundZeta',
    metric: 'T2 tempo até 90% da transferência (s)',
    run: (t) => stepSteer(t).transfer90,
    levels: [0.3, 0.7, 1.1, 1.5],
    shape: 'sobe',
  },
  {
    id: 'arbFront',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [0, 260, 500, 800],
    shape: 'sobe',
  },
  {
    id: 'arbRear',
    metric: 'T1 subesterço a 0,8 g (°)',
    run: (t) => circle(t).understeer,
    levels: [0, 190, 450, 800],
    shape: 'cai',
  },
  {
    id: 'arbRear',
    metric: 'T3 acelerador que solta a traseira',
    run: throttleToSlide,
    levels: [0, 190, 450, 800],
    shape: 'cai',
  },
  {
    id: 'rideHeightMm',
    metric: 'T1 transferência lateral por g (fração do peso)',
    run: (t) => circle(t).transferPerG,
    levels: [90, 105, 120, 135, 150],
    shape: 'sobe',
  },
  {
    id: 'rideHeightMm',
    metric: 'com molas no mínimo e sem barras, T2 pico de carga em uma roda (N)',
    run: (t) => stepSteer(t).peakLoad,
    levels: [90, 100, 110, 120],
    shape: 'cai',
    fixed: { p: { springFront: 30, springRear: 25, arbFront: 0, arbRear: 0 } },
  },
  {
    id: 'finalDrive',
    metric: 'T5 força nas rodas em 2ª a 45 km/h, 40% de acelerador (N)',
    run: (t) => inGear(t, 2, 45).force,
    levels: [3.3, 3.8, 4.3, 4.9],
    shape: 'sobe',
  },
  gear(1, 30),
  gear(2, 45),
  gear(3, 65),
  gear(4, 85),
  gear(5, 110),
  {
    id: 'gear2',
    metric: 'T4 giro médio do drift em 2ª (rpm)',
    run: (t) => driftCircle(t).rpm,
    levels: [0.85, 0.95, 1.05, 1.15],
    shape: 'sobe',
  },
  {
    id: 'brakeBias',
    metric: 'T11 pedal em que a traseira trava',
    run: (t) => brakeRamp(t).rear,
    levels: [0.5, 0.6, 0.7],
    shape: 'sobe',
  },
  {
    id: 'brakeBias',
    metric: 'T11 quanto a frente trabalha a mais que a traseira (1 = pico)',
    run: (t) => brakeRamp(t).frontLead,
    levels: [0.5, 0.6, 0.7, 0.8],
    shape: 'sobe',
  },
  {
    id: 'handbrakeTorque',
    metric: 'T8 ângulo depois de 0,6 s (°)',
    run: (t) => handbrakeTurn(t).angle,
    levels: [800, 1300, 1800, 2400, 3500],
    shape: 'sobe',
  },
];

const report: string[] = [];
afterAll(() => console.log(report.join('\n')));
/** Mede um degrau. O ponto de partida se repete entre parâmetros: guarda para não simular de novo. */
const known = new Map<string, number>();
function measure(row: Row, level: number, scale = 1): number {
  const p = { ...BASE_SETUP, ...row.fixed?.p, [row.id]: level };
  const t: Try = { ...row.fixed, p, scale };
  const key = row.run.toString() + JSON.stringify(t);
  const v = known.get(key) ?? row.run(t);
  known.set(key, v);
  return v;
}

describe('cada ajuste muda o carro na direção esperada', () => {
  test.each(rows.map((r) => [r.id, r.metric, r] as const))('%s: %s', (id, metric, row) => {
    const v = row.levels.map((x) => measure(row, x));
    const base = BASE_SETUP[id] as number;
    const near = [0.99, 1, 1.01].map((k) => measure(row, base, k));
    const noise = (Math.max(...near) - Math.min(...near)) / 2;
    report.push(
      `${id} | ${metric} | ${row.levels.map((x, i) => `${x}: ${+v[i].toPrecision(4)}`).join(' · ')} | ±${noise.toPrecision(2)} | ${JSON.stringify(row.shape)}`,
    );
    const { shape } = row;
    const turn = typeof shape === 'string' ? 0 : 'pico' in shape ? shape.pico : shape.vale;
    const sign = shape === 'cai' || (typeof shape === 'object' && 'pico' in shape) ? -1 : 1;
    // `sign` vale depois da virada; antes dela, o contrário. Sem inversão, a virada é o primeiro degrau
    for (let i = 1; i < v.length; i++)
      expect((v[i] - v[i - 1]) * (i > turn ? sign : -sign), `degrau ${i}`).toBeGreaterThan(0);
    expect(Math.abs(v[v.length - 1] - v[turn])).toBeGreaterThan(3 * noise);
    if (turn > 0) expect(Math.abs(v[0] - v[turn])).toBeGreaterThan(3 * noise);
  });

  test('nenhum parâmetro ficou sem teste causal', () => {
    // `diff` é escolha, não número: está em causal.test.ts
    const tested = new Set<string>([...rows.map((r) => r.id), 'diff']);
    expect(Object.keys(BASE_SETUP).filter((id) => !tested.has(id))).toEqual([]);
  });
});

describe('limites previstos na tabela', () => {
  test.each([
    ['bumpZeta', 0.2, 1],
    ['reboundZeta', 0.3, 1.5],
  ] as const)('%s não muda a transferência final em mais de 2%%', (id, lo, hi) => {
    const a = stepSteer({ p: { [id]: lo } }).finalTransfer;
    const b = stepSteer({ p: { [id]: hi } }).finalTransfer;
    expect(Math.abs(a / b - 1)).toBeLessThan(0.02);
  });
  test('esterço além de 55° não aumenta o ângulo recuperado com 270 cv', () => {
    const [a, b] = [55, 65].map((steerLockDeg) => recoverable({ p: { steerLockDeg } }));
    // A medida tem resolução de 0,5°; de 35° a 50° de esterço, a diferença passa de 10°
    expect(Math.abs(b - a)).toBeLessThan(1);
  });
  test('peso não muda a velocidade do drift em equilíbrio como muda a potência', () => {
    const [a, b] = [1000, 1600].map((massKg) => driftCircle({ p: { massKg } }));
    expect(Math.abs(b.speed / a.speed - 1)).toBeLessThan(0.07);
    expect(b.powerCv / a.powerCv).toBeGreaterThan(1.3);
  });
  test('balanço de freio decide qual eixo trava primeiro', () => {
    const back = brakeRamp({ p: { brakeBias: 0.55 } });
    const front = brakeRamp({ p: { brakeBias: 0.8 } });
    expect(back.rear).toBeLessThan(back.front);
    expect(front.front).toBeLessThan(front.rear);
  });
  test('relação final curta demais bate no limite de giro antes de 60 km/h em 1ª', () => {
    expect(launch({ p: { finalDrive: 4.9 } })).toBeNaN();
    expect(launch({ p: { finalDrive: 4.4 } })).toBeLessThan(4);
  });
});
