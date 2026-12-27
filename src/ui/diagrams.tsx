import type { ComponentChildren } from 'preact';
import type { ParamId, SetupParams } from '../contracts';
import { nf, TURBO_CURVES } from './setup-info';

/** Desenhos simples de cada ajuste. Reagem ao valor; ângulos pequenos são aumentados, e a legenda diz quanto. */
const frac = (x: number, lo: number, hi: number): number => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
const rad = (d: number): number => (d * Math.PI) / 180;

interface Drawing {
  alt: string;
  /** O que o desenho mostra agora, com número. */
  note: string;
  art: ComponentChildren;
}

const Ground = ({ y = 104 }: { y?: number }) => <path d={`M 10 ${y} H 230`} class="d-ground" />;
const Arrow = ({ x, y, dx, dy, kind }: { x: number; y: number; dx: number; dy: number; kind: string }) => {
  const size = Math.hypot(dx, dy);
  if (size < 2) return null;
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`} class={`d-arrow ${kind}`}>
      <path d={`M 0 0 H ${Math.max(0, size - 8)}`} />
      <path d={`M ${size} 0 l -10 -6 v 12 z`} class="head" />
    </g>
  );
};
const Text = ({
  x,
  y,
  children,
  end,
}: {
  x: number;
  y: number;
  children: ComponentChildren;
  end?: boolean;
}) => (
  <text x={x} y={y} text-anchor={end ? 'end' : 'middle'}>
    {children}
  </text>
);

/** Carro de lado, com o nariz para a direita. */
const Side = ({ dy = 0 }: { dy?: number }) => (
  <g transform={`translate(0 ${dy})`}>
    <path d="M 38 82 L 40 64 L 74 60 L 96 42 L 138 42 L 164 60 L 200 66 L 204 82 Z" class="d-body" />
    <path d="M 82 60 L 100 47 L 134 47 L 152 60 Z" class="d-glass" />
  </g>
);
const Spinner = ({ x, y, r, seconds }: { x: number; y: number; r: number; seconds: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} class="d-tire" />
    <g
      class="d-spin"
      style={{ animationDuration: `${seconds}s`, animationPlayState: seconds > 0 ? 'running' : 'paused' }}
    >
      <path d={`M 0 ${-r * 0.62} V ${r * 0.62} M ${-r * 0.62} 0 H ${r * 0.62}`} class="d-spoke" />
    </g>
  </g>
);

/** Duas rodas vistas de cima, com o carro apontado para cima. */
const TopWheels = ({
  y,
  left,
  right,
  cls = '',
}: {
  y: number;
  left: number;
  right: number;
  cls?: string;
}) => (
  <g>
    <path d={`M 78 ${y} H 162`} class="d-axle" />
    {[
      [78, left],
      [162, right],
    ].map(([x, a]) => (
      <g key={x} transform={`translate(${x} ${y})`}>
        <g class={cls}>
          <rect x={-8} y={-20} width={16} height={40} rx={4} class="d-tire" transform={`rotate(${a})`} />
        </g>
      </g>
    ))}
  </g>
);

function power(p: SetupParams): Drawing {
  const k = frac(p.powerCv, 150, 600);
  return {
    alt: 'Carro de lado com a força do motor comparada ao limite do pneu traseiro',
    note:
      p.powerCv > 300
        ? 'A força do motor passa fácil do limite do pneu.'
        : 'A força fica perto do limite do pneu.',
    art: (
      <>
        <Ground />
        <Side />
        <Spinner x={70} y={86} r={18} seconds={1.6 - 1.3 * k} />
        <Spinner x={172} y={86} r={18} seconds={2.4} />
        <Arrow x={70} y={112} dx={40 + 120 * k} dy={0} kind="hot" />
        <path d="M 128 105 V 119" class="d-limit" />
        <Text x={132} y={16}>
          limite do pneu: traço claro
        </Text>
      </>
    ),
  };
}
function turbo(p: SetupParams): Drawing {
  const t = TURBO_CURVES[p.turbo];
  // Pé embaixo com o giro já alto: quanto da força chega em cada instante
  const x = (s: number): number => 20 + s * 88;
  const y = (k: number): number => 104 - k * 78;
  const line = Array.from({ length: 49 }, (_, i) => {
    const s = i / 20;
    return `${i ? 'L' : 'M'} ${x(s).toFixed(1)} ${y(t.base + (1 - t.base) * (1 - Math.exp(-s / t.fill))).toFixed(1)}`;
  }).join(' ');
  return {
    alt: 'Força do motor depois de pisar fundo, ao longo do tempo',
    note:
      t.base === 1
        ? 'Toda a força chega assim que você pisa.'
        : `Começa com ${nf(t.base * 100)}% da força e chega perto do total em ${nf(t.fill * 2.3, 1)} s, com o giro alto.`,
    art: (
      <>
        <path d="M 20 104 H 232 M 20 104 V 14" class="d-ground" />
        <path d={`M 20 ${y(1)} H 232`} class="d-limit" />
        <path d={`M 20 104 V ${y(t.base)}`} class="d-line hot" />
        <path d={line} class="d-line hot" style={{ fill: 'none' }} />
        <Text x={74} y={16}>
          força máxima
        </Text>
        <Text x={226} y={118} end>
          tempo depois de pisar
        </Text>
      </>
    ),
  };
}
function gears(p: SetupParams, id: ParamId): Drawing {
  const base = [3.3, 1.95, 1.37, 1.05, 0.82];
  const n = id === 'finalDrive' ? 0 : Number(id.slice(4));
  const top = (i: number, g = p[`gear${(i + 1) as 1}`], f = p.finalDrive): number =>
    (7200 * Math.PI * 0.34 * 3.6) / (30 * base[i] * g * f);
  const x = (kmh: number): number => 20 + Math.min(210, kmh * 0.75);
  const line = (v: number): string => `M 20 104 L ${x(v)} 22`;
  return {
    alt: 'Giro do motor conforme a velocidade, uma linha por marcha',
    note: n
      ? `A ${n}ª chega ao limite perto de ${nf(top(n - 1))} km/h.`
      : `A 2ª chega ao limite perto de ${nf(top(1))} km/h.`,
    art: (
      <>
        <path d="M 20 104 H 232 M 20 104 V 14" class="d-ground" />
        <path d="M 20 22 H 232" class="d-limit" />
        {base.map((_, i) => (
          <path key={i} d={line(top(i))} class={`d-line ${n === i + 1 || !n ? 'hot' : ''}`} />
        ))}
        {base.map((_, i) => (
          <Text key={i} x={x(top(i)) - 3} y={34 + (i % 2) * 12} end>{`${i + 1}ª`}</Text>
        ))}
        <Text x={226} y={118} end>
          velocidade
        </Text>
        <Text x={60} y={12}>
          limite de giro
        </Text>
      </>
    ),
  };
}
function diff(p: SetupParams): Drawing {
  const slow = p.diff === 'open' ? 2.6 : p.diff === 'lsd' ? 1.3 : 0.8;
  const link = { open: 'livre', lsd: 'preso em parte', welded: 'uma peça só' }[p.diff];
  return {
    alt: 'Eixo traseiro com o giro de cada roda ao acelerar em curva',
    note: `Entre as rodas: ${link}.`,
    art: (
      <>
        <path
          d="M 62 60 H 178"
          class="d-axle"
          style={{
            strokeDasharray: p.diff === 'open' ? '4 9' : p.diff === 'lsd' ? '14 5' : 'none',
            strokeWidth: 7,
          }}
        />
        <circle cx={120} cy={60} r={14} class="d-body" />
        <Spinner x={50} y={60} r={34} seconds={0.8} />
        <Spinner x={190} y={60} r={34} seconds={slow} />
        <Text x={50} y={112}>
          de dentro
        </Text>
        <Text x={190} y={112}>
          de fora
        </Text>
      </>
    ),
  };
}
function compound(p: SetupParams, rear: boolean): Drawing {
  const c = rear ? p.compoundRear : p.compoundFront;
  return {
    alt: 'Pneu visto de lado com a seta de aderência no seco e no molhado',
    note: ['Fraco no seco, melhor na chuva.', 'Meio-termo.', 'Forte no seco, pior na chuva.'][c - 1],
    art: (
      <>
        <Ground />
        <circle cx={58} cy={68} r={36} class="d-tire" />
        <circle cx={58} cy={68} r={18} class="d-body" />
        {Array.from({ length: 14 - c * 4 }, (_, i) => {
          const a = (i / (14 - c * 4)) * Math.PI * 2;
          return (
            <path
              key={i}
              d={`M ${58 + Math.cos(a) * 28} ${68 + Math.sin(a) * 28} L ${58 + Math.cos(a) * 36} ${68 + Math.sin(a) * 36}`}
              class="d-limit"
            />
          );
        })}
        <Text x={128} y={42}>
          seco
        </Text>
        <Arrow x={150} y={38} dx={[42, 50, 72][c - 1]} dy={0} kind="hot" />
        <Text x={128} y={78}>
          chuva
        </Text>
        <Arrow x={150} y={74} dx={[36, 31, 25][c - 1]} dy={0} kind="cool" />
      </>
    ),
  };
}
/** O mesmo ponto ótimo da simulação (psi). */
const PRESSURE_BEST = 32;
function pressure(p: SetupParams, rear: boolean): Drawing {
  const v = rear ? p.pressureRear : p.pressureFront;
  const off = (v - PRESSURE_BEST) / (v > PRESSURE_BEST ? 13 : 14);
  // Baixa: apoia nas bordas. Alta: apoia no meio
  const curve = 104 + Math.max(-9, Math.min(0, off * 12));
  const width = 64 - 26 * Math.max(0, off) - 8 * Math.max(0, -off);
  return {
    alt: 'Corte do pneu com a área que toca o chão',
    note:
      Math.abs(v - PRESSURE_BEST) <= 5
        ? 'Perto do ponto certo: o pneu apoia por inteiro.'
        : v > PRESSURE_BEST
          ? 'Cheio demais: apoia só no meio.'
          : 'Murcho demais: apoia nas bordas e amassa.',
    art: (
      <>
        <Ground />
        <path
          d={`M 82 40 Q 66 ${72 + off * 4} ${off > 0 ? 84 : 78} ${off > 0 ? 98 : 104} Q 120 ${off > 0 ? 112 - (1 - off) * 6 : curve} ${off > 0 ? 156 : 162} ${off > 0 ? 98 : 104} Q 174 ${72 + off * 4} 158 40 Z`}
          class="d-tire"
        />
        <path d="M 88 40 H 152" class="d-axle" />
        <rect x={120 - width / 2} y={108} width={width} height={5} rx={2} class="d-hot" />
        <Text x={200} y={114}>
          contato
        </Text>
        <Text x={120} y={30}>{`${nf(v)} psi`}</Text>
      </>
    ),
  };
}
function lock(p: SetupParams): Drawing {
  const a = p.steerLockDeg;
  return {
    alt: 'Rodas da frente vistas de cima, virando até o batente',
    note: `As rodas viram até ${nf(a)}° para cada lado.`,
    art: (
      <>
        <path
          d={`M 120 88 L ${120 - Math.sin(rad(a)) * 76} ${88 - Math.cos(rad(a)) * 76} A 76 76 0 0 1 ${120 + Math.sin(rad(a)) * 76} ${88 - Math.cos(rad(a)) * 76} Z`}
          class="d-fan"
        />
        <g style={{ '--sway': `${a}deg` }}>
          <TopWheels y={78} left={0} right={0} cls="d-sway" />
        </g>
        <Text x={120} y={116}>{`${nf(a)}°`}</Text>
      </>
    ),
  };
}
function ackermann(p: SetupParams): Drawing {
  const d = p.ackermann * 6.5;
  return {
    alt: 'Rodas da frente em curva, vistas de cima, com ângulos diferentes',
    note: `Em curva fechada, a de dentro vira ${nf(d, 1)}° a mais (no desenho, 3 vezes maior).`,
    art: (
      <>
        <TopWheels y={64} left={-24 - d * 3} right={-24} />
        <Text x={78} y={112}>
          de dentro
        </Text>
        <Text x={162} y={112}>
          de fora
        </Text>
      </>
    ),
  };
}
function camber(p: SetupParams, rear: boolean): Drawing {
  const c = rear ? p.camberRearDeg : p.camberFrontDeg;
  const best = rear ? -0.5 : -4;
  const width = 40 - 24 * Math.min(1, Math.abs(c - best) / 5);
  return {
    alt: 'Carro visto de frente, com a inclinação das rodas',
    note: `${c < 0 ? 'Topo para dentro' : c > 0 ? 'Topo para fora' : 'Roda em pé'}: ${nf(Math.abs(c), 1)}° (no desenho, 3 vezes maior).`,
    art: (
      <>
        <Ground />
        <path d="M 78 84 L 82 52 L 100 34 H 140 L 158 52 L 162 84 Z" class="d-body" />
        <path d="M 92 52 L 104 39 H 136 L 148 52 Z" class="d-glass" />
        {[
          [66, 1],
          [174, -1],
        ].map(([x, s]) => (
          <g key={x} transform={`translate(${x} 104) rotate(${-c * 3 * s})`}>
            <rect x={-9} y={-46} width={18} height={46} rx={4} class="d-tire" />
          </g>
        ))}
        {[66, 174].map((x) => (
          <rect key={x} x={x - width / 4} y={108} width={width / 2} height={5} rx={2} class="d-hot" />
        ))}
      </>
    ),
  };
}
function caster(p: SetupParams): Drawing {
  const a = p.casterDeg;
  const reach = Math.tan(rad(a * 2)) * 48;
  return {
    alt: 'Roda dianteira de lado, com o eixo da direção inclinado',
    note: `Eixo inclinado ${nf(a, 1)}° (no desenho, 2 vezes maior). Mais inclinado, a roda se alinha antes.`,
    art: (
      <>
        <Ground />
        <circle cx={120} cy={70} r={34} class="d-tire" />
        <circle cx={120} cy={70} r={16} class="d-body" />
        <path d={`M ${120 - Math.tan(rad(a * 2)) * 52} 18 L ${120 + reach * 0.7} 104`} class="d-line hot" />
        <path d={`M 120 108 H ${120 + reach * 0.7}`} class="d-limit" />
        <Arrow x={196} y={52} dx={24} dy={0} kind="cool" />
        <Text x={206} y={42}>
          frente
        </Text>
      </>
    ),
  };
}
function toe(p: SetupParams, rear: boolean): Drawing {
  const t = rear ? p.toeRearDeg : p.toeFrontDeg;
  return {
    alt: 'Duas rodas vistas de cima, com as pontas abertas ou fechadas',
    note: `${t > 0 ? 'Pontas para dentro' : t < 0 ? 'Pontas para fora' : 'Rodas retas'}: ${nf(Math.abs(t), 2)}° (no desenho, 40 vezes maior).`,
    art: (
      <>
        <TopWheels y={62} left={t * 40} right={-t * 40} />
        <Arrow x={120} y={52} dx={0} dy={-34} kind="cool" />
        <Text x={120} y={112}>
          {rear ? 'rodas de trás' : 'rodas da frente'}
        </Text>
      </>
    ),
  };
}
/** Carroceria vista de trás em curva: inclina mais com mola e barra moles. */
function roll(p: SetupParams, id: ParamId): Drawing {
  const spring = id.startsWith('spring');
  const front = id === 'springFront' || id === 'arbFront';
  const v = p[id] as number;
  const k = spring ? frac(v, front ? 30 : 25, front ? 130 : 120) : frac(v, 0, 800);
  const angle = spring ? 11 - 7 * k : 8 - 5 * k;
  const shift = 0.25 + 0.4 * k;
  return {
    alt: 'Eixo do carro em curva, com a inclinação da carroceria e o peso em cada roda',
    note: spring
      ? `Mola mais ${k > 0.5 ? 'dura: inclina menos' : 'mole: inclina mais'}. (Inclinação aumentada.)`
      : `Barra ${v === 0 ? 'ausente' : k > 0.45 ? 'dura' : 'macia'}: ${k > 0.45 ? 'joga mais' : 'joga menos'} peso em uma roda só deste eixo.`,
    art: (
      <>
        <Ground />
        <g class="d-lean" style={{ '--lean': `${angle}deg` }}>
          <path d="M 76 76 L 80 48 L 98 32 H 142 L 160 48 L 164 76 Z" class="d-body" />
        </g>
        {[62, 162].map((x) => (
          <rect key={x} x={x} y={64} width={16} height={40} rx={4} class="d-tire" />
        ))}
        {!spring && <path d="M 78 90 H 162" class="d-line hot" style={{ strokeWidth: 1 + 8 * k }} />}
        {spring &&
          [86, 154].map((x) => (
            <path
              key={x}
              d={`M ${x} 78 l 6 4 l -12 4 l 12 4 l -12 4 l 6 4`}
              class="d-line hot"
              style={{ strokeWidth: 1.5 + 3 * k }}
            />
          ))}
        <rect x={62} y={108} width={16} height={4 + 6 * (1 - shift)} class="d-cool" />
        <rect x={162} y={108} width={16} height={4 + 10 * shift} class="d-hot" />
        <Text x={206} y={58}>
          {front ? 'na frente' : 'atrás'}
        </Text>
      </>
    ),
  };
}
function damper(p: SetupParams, id: ParamId): Drawing {
  const zeta = p[id] as number;
  const z = Math.min(0.98, id === 'bumpZeta' ? zeta : zeta * 0.65);
  const w = Math.sqrt(1 - z * z);
  let d = 'M 20 96';
  for (let i = 0; i <= 80; i++) {
    const t = (i / 80) * 14;
    const y = 1 - Math.exp(-z * t) * (Math.cos(w * t) + (z / w) * Math.sin(w * t));
    d += ` L ${(20 + i * 2.6).toFixed(1)} ${(96 - y * 48).toFixed(1)}`;
  }
  return {
    alt: 'Como o peso chega ao valor final ao longo do tempo',
    note:
      zeta < 0.45 ? 'Mole: chega antes e balança.' : 'Duro: chega depois e balança menos. O final é igual.',
    art: (
      <>
        <path d="M 20 104 H 232 M 20 104 V 12" class="d-ground" />
        <path d="M 20 48 H 232" class="d-limit" />
        <path d={d} class="d-line hot" />
        <Text x={226} y={118} end>
          tempo
        </Text>
        <Text x={190} y={36}>
          peso final
        </Text>
      </>
    ),
  };
}
function height(p: SetupParams): Drawing {
  const up = (p.rideHeightMm - 120) / 3;
  return {
    alt: 'Carro de lado, com a altura do chão',
    note: `${nf(p.rideHeightMm)} mm do chão (no desenho, a diferença é maior).`,
    art: (
      <>
        <Ground />
        <Side dy={-up + 4} />
        <Spinner x={70} y={86} r={18} seconds={3} />
        <Spinner x={172} y={86} r={18} seconds={3} />
        <path d={`M 120 ${86 - up} V 104 M 112 ${86 - up} H 128`} class="d-line hot" />
      </>
    ),
  };
}
function brakes(p: SetupParams): Drawing {
  const f = p.brakeBias;
  return {
    alt: 'Carro de lado, com a força de freio em cada eixo',
    note: `${nf(f * 100)}% na frente e ${nf((1 - f) * 100)}% atrás.`,
    art: (
      <>
        <Ground />
        <Side />
        <Spinner x={70} y={86} r={18} seconds={0} />
        <Spinner x={172} y={86} r={18} seconds={0} />
        <Arrow x={172} y={112} dx={-90 * f} dy={0} kind="hot" />
        <Arrow x={70} y={112} dx={-90 * (1 - f)} dy={0} kind="cool" />
      </>
    ),
  };
}
/** Medido (docs/PHYSICS_SPEC.md, 9.1): torque e ângulo depois de 0,6 s de alavanca. */
const HANDBRAKE = [
  [800, 3.6],
  [1300, 10.6],
  [1800, 14.1],
  [2400, 23.6],
  [2800, 29.5],
  [3500, 30.9],
];
function handbrake(p: SetupParams): Drawing {
  const t = p.handbrakeTorque;
  const i = Math.max(
    1,
    HANDBRAKE.findIndex(([x]) => x >= t),
  );
  const [[x0, a0], [x1, a1]] = [HANDBRAKE[i - 1], HANDBRAKE[i]];
  const angle = a0 + ((a1 - a0) * (t - x0)) / (x1 - x0);
  return {
    alt: 'Carro visto de cima, com o quanto a traseira sai ao puxar a alavanca',
    note: `Em 0,6 s de alavanca, a traseira sai cerca de ${nf(angle)}°.`,
    art: (
      <>
        <path d="M 10 60 H 230" class="d-limit" />
        <g class="d-swing" style={{ '--swing': `${angle}deg` }}>
          <rect x={64} y={40} width={92} height={40} rx={12} class="d-body" />
          <path d="M 116 45 H 136 V 75 H 116 Z" class="d-glass" />
          {[
            [76, 38],
            [76, 82],
          ].map(([x, y]) => (
            <rect key={y} x={x} y={y - 4} width={22} height={8} rx={2} class="d-hot" />
          ))}
          {[38, 82].map((y) => (
            <rect key={y} x={124} y={y - 4} width={22} height={8} rx={2} class="d-tire" />
          ))}
        </g>
        <Arrow x={180} y={60} dx={40} dy={0} kind="cool" />
      </>
    ),
  };
}
function weight(p: SetupParams, id: ParamId): Drawing {
  const f = p.frontWeight;
  const m = frac(p.massKg, 1000, 1600);
  const size = id === 'massKg' ? 12 + 14 * m : 16;
  return {
    alt: 'Carro de lado, com o centro de peso e a carga em cada eixo',
    note: `Frente: ${nf(p.massKg * f)} kg. Trás: ${nf(p.massKg * (1 - f))} kg.`,
    art: (
      <>
        <Ground />
        <Side />
        <Spinner x={70} y={86} r={18} seconds={3} />
        <Spinner x={172} y={86} r={18} seconds={3} />
        <circle cx={70 + 102 * f} cy={64} r={size / 2 + 3} class="d-hot" />
        <Arrow x={70} y={18} dx={0} dy={(24 + 20 * m) * 2 * (1 - f)} kind="cool" />
        <Arrow x={172} y={18} dx={0} dy={(24 + 20 * m) * 2 * f} kind="cool" />
      </>
    ),
  };
}

export function drawingOf(id: ParamId, p: SetupParams): Drawing {
  switch (id) {
    case 'powerCv':
      return power(p);
    case 'turbo':
      return turbo(p);
    case 'diff':
      return diff(p);
    case 'compoundFront':
    case 'compoundRear':
      return compound(p, id === 'compoundRear');
    case 'pressureFront':
    case 'pressureRear':
      return pressure(p, id === 'pressureRear');
    case 'steerLockDeg':
      return lock(p);
    case 'ackermann':
      return ackermann(p);
    case 'camberFrontDeg':
    case 'camberRearDeg':
      return camber(p, id === 'camberRearDeg');
    case 'casterDeg':
      return caster(p);
    case 'toeFrontDeg':
    case 'toeRearDeg':
      return toe(p, id === 'toeRearDeg');
    case 'springFront':
    case 'springRear':
    case 'arbFront':
    case 'arbRear':
      return roll(p, id);
    case 'bumpZeta':
    case 'reboundZeta':
      return damper(p, id);
    case 'rideHeightMm':
      return height(p);
    case 'brakeBias':
      return brakes(p);
    case 'handbrakeTorque':
      return handbrake(p);
    case 'massKg':
    case 'frontWeight':
      return weight(p, id);
    default:
      return gears(p, id);
  }
}

export function Diagram({ id, p }: { id: ParamId; p: SetupParams }) {
  const d = drawingOf(id, p);
  return (
    <figure class="diagram">
      <svg viewBox="0 0 240 122" role="img" aria-label={d.alt}>
        {d.art}
      </svg>
      <figcaption>{d.note}</figcaption>
    </figure>
  );
}
