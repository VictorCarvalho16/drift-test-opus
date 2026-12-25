import type { DiffType, SetupParams } from '../contracts';

const n = (v: number, d = 0): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const DIFFS: { id: DiffType; name: string; note: string }[] = [
  { id: 'open', name: 'Aberto', note: 'Uma roda pode girar sozinha e gastar a força.' },
  { id: 'lsd', name: 'Autoblocante (LSD)', note: 'Trava aos poucos quando você acelera.' },
  { id: 'welded', name: 'Soldado', note: 'As duas rodas sempre giram juntas.' },
];

export interface ParamInfo {
  id: 'powerCv' | 'camberFrontDeg' | 'diff';
  title: string;
  phrase: string;
  effect: string;
  feel: string;
  cost: string;
  /** Faixa indicada para começar. */
  beginner?: [number, number];
  step?: number;
  simplified?: string;
}
/** Textos de docs/discovery/setup-and-teaching.md, seção 1.2. */
export const PARAMS: ParamInfo[] = [
  {
    id: 'powerCv',
    title: 'Potência',
    phrase: 'Mais força para patinar, menos espaço para errar.',
    effect: 'Solta a traseira e sustenta mais ângulo.',
    feel: 'A traseira sai com menos acelerador.',
    cost: 'Sobra menos margem no pedal.',
    beginner: [180, 280],
    step: 10,
  },
  {
    id: 'camberFrontDeg',
    title: 'Camber dianteiro',
    phrase: 'Inclina o pneu para ele apoiar inteiro na curva.',
    effect: 'Negativo é o topo da roda para dentro. Compensa a inclinação da carroceria e do contraesterço.',
    feel: 'Perto do ponto certo, a frente segura mais. É um efeito pequeno: até uns 10% de aderência.',
    cost: 'Em excesso, a frente escorrega antes, na curva, e freia pior.',
    beginner: [-5, -3],
    step: 0.5,
    simplified: 'O camber entra como um fator de aderência, sem temperatura nem desgaste do pneu.',
  },
  {
    id: 'diff',
    title: 'Diferencial',
    phrase: 'Faz as duas rodas de trás trabalharem juntas.',
    effect: 'Quanto mais bloqueio, mais as duas rodas giram na mesma velocidade.',
    feel: 'Com bloqueio, o deslize é contínuo. Aberto, uma roda patina e o drift morre.',
    cost: 'Com mais bloqueio, o carro resiste a virar em curva lenta.',
    simplified: 'O LSD usa 60% de bloqueio acelerando e 40% no freio-motor, valores estimados.',
  },
];

export const describeValue = (id: ParamInfo['id'], p: SetupParams): string =>
  id === 'powerCv'
    ? `${n(p.powerCv)} cv`
    : id === 'camberFrontDeg'
      ? `${n(p.camberFrontDeg, 1).replace('-', '−')}°`
      : DIFFS.find((d) => d.id === p.diff)!.name;
export const describeSetup = (p: SetupParams): string =>
  [
    describeValue('powerCv', p),
    `camber ${describeValue('camberFrontDeg', p)}`,
    describeValue('diff', p),
  ].join(' · ');
