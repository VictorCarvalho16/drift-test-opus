import {
  BASE_SETUP,
  RANGES,
  type AssistId,
  type DiffType,
  type ParamId,
  type SetupParams,
  type TurboSize,
} from '../contracts';

export const nf = (v: number, d = 0): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');

export type Group = 'motor' | 'pneus' | 'direcao' | 'suspensao' | 'freios' | 'peso';
export const GROUPS: { id: Group; name: string }[] = [
  { id: 'motor', name: 'Motor e câmbio' },
  { id: 'pneus', name: 'Pneus' },
  { id: 'direcao', name: 'Direção' },
  { id: 'suspensao', name: 'Suspensão' },
  { id: 'freios', name: 'Freios' },
  { id: 'peso', name: 'Peso' },
];

export interface Choice {
  value: number | DiffType;
  name: string;
  note: string;
}
export interface ParamInfo {
  id: ParamId;
  group: Group;
  title: string;
  /** Explicação em uma frase. */
  phrase: string;
  feel: string;
  cost: string;
  show(p: SetupParams): string;
  step?: number;
  /** Opções fixas, no lugar do controle deslizante. */
  choices?: Choice[];
  /** Faixa indicada para começar. */
  good?: readonly [number, number];
  goodText: string;
  /** O efeito existe nos testes, mas é pequeno demais para prometer. */
  small?: string;
  /** Ajudas que podem esconder este ajuste. */
  masks: readonly AssistId[];
  simplified?: string;
}

const compounds = (rear: boolean): Choice[] => [
  {
    value: 1,
    name: '1 · Rua',
    note: rear ? 'Solta cedo no seco. É o melhor na chuva.' : 'O melhor na chuva.',
  },
  { value: 2, name: '2 · Esportivo', note: 'Meio-termo, bom para tudo.' },
  { value: 3, name: '3 · Semi-slick', note: 'Gruda mais no seco e é o pior na chuva.' },
];
const WET = 'O piso molhado é igual na pista toda: sem poças nem trilho seco.';
const PRESSURE =
  'O efeito vem de um pneu esportivo medido em máquina, de 33 a 45 psi. Fora dessa faixa, é estimativa.';
const gear = (n: 1 | 2 | 3 | 4 | 5, feel: string): ParamInfo => {
  const id = `gear${n}` as const;
  return {
    id,
    group: 'motor',
    title: `${n}ª marcha`,
    phrase: `Escolhe em que giro o motor trabalha na ${n}ª.`,
    feel,
    cost: 'Mais curta, o motor chega antes ao limite. Mais longa, ele perde força.',
    show: (p) =>
      `${nf((p[id] - 1) * 100) === '0' ? '±0' : `${p[id] > 1 ? '+' : ''}${nf((p[id] - 1) * 100)}`}%`,
    step: 0.01,
    good: [0.97, 1.03],
    goodText: 'De −3% a +3%. Para começar, não mexa.',
    masks: ['spinControl', 'autoGear'],
  };
};

/** Textos de docs/discovery/setup-and-teaching.md, seção 1.2, corrigidos pelo que foi medido em docs/PHYSICS_SPEC.md, 9.1. */
export const PARAMS: readonly ParamInfo[] = [
  {
    id: 'powerCv',
    group: 'motor',
    title: 'Potência',
    phrase: 'Mais força para patinar, menos espaço para errar.',
    feel: 'A traseira solta com menos acelerador: com 270 cv, só com o pedal quase todo; com 600 cv, na metade.',
    cost: 'Sobra menos margem no pedal, e é mais fácil rodar.',
    show: (p) => `${nf(p.powerCv)} cv`,
    step: 10,
    good: [180, 280],
    goodText: 'De 180 a 280 cv.',
    masks: ['spinControl', 'angleLimit'],
  },
  {
    id: 'turbo',
    group: 'motor',
    title: 'Turbo',
    phrase: 'Quanto maior o turbo, mais a força demora a chegar.',
    feel: 'Você pisa e a força vem depois, de uma vez. Se soltar o acelerador no drift, ela demora a voltar.',
    cost: 'Em giro baixo o motor fica fraco. É preciso acelerar antes da curva e manter o giro alto.',
    show: (p) => TURBO_NAMES[p.turbo],
    choices: [
      { value: 0, name: 'Original', note: 'A força chega na hora.' },
      { value: 1, name: 'Médio', note: 'Atraso curto; fica cheio a partir de 3.000 rpm.' },
      { value: 2, name: 'Grande', note: 'Atraso longo; só fica cheio a partir de 3.800 rpm.' },
    ],
    goodText: 'Original para aprender; Médio para sentir o atraso.',
    masks: ['spinControl'],
    simplified:
      'O turbo não muda a potência máxima, só quando ela chega. No Original o atraso não é simulado. Os números são estimados.',
  },
  {
    id: 'diff',
    group: 'motor',
    title: 'Diferencial',
    phrase: 'Faz as duas rodas de trás trabalharem juntas.',
    feel: 'Com bloqueio, o deslize é contínuo. Aberto, a roda de dentro patina sozinha e o drift morre.',
    cost: 'Com mais bloqueio, o carro resiste a virar em curva lenta.',
    show: (p) => DIFFS.find((d) => d.id === p.diff)!.name,
    choices: [
      { value: 'open', name: 'Aberto', note: 'Uma roda pode girar sozinha e gastar a força.' },
      { value: 'lsd', name: 'Autoblocante (LSD)', note: 'Trava aos poucos quando você acelera.' },
      { value: 'welded', name: 'Soldado', note: 'As duas rodas sempre giram juntas.' },
    ],
    goodText: 'Autoblocante (LSD).',
    masks: ['spinControl'],
    simplified:
      'O LSD usa 60% de bloqueio acelerando e 42% no freio-motor, da tabela de um fabricante de LSD. O bloqueio é fixo: o desgaste não entra.',
  },
  {
    id: 'finalDrive',
    group: 'motor',
    title: 'Relação final',
    phrase: 'Curta (número maior) tem força; longa tem velocidade.',
    feel: 'Mais curta, a roda recebe mais força e patina fácil. De 3,3 para 4,9, a força sobe quase 60%.',
    cost: 'Curta demais, o motor bate no limite de giro cedo e pede troca de marcha.',
    show: (p) => `${nf(p.finalDrive, 2)}:1`,
    step: 0.05,
    good: [3.9, 4.5],
    goodText: 'De 3,90 a 4,50.',
    masks: ['spinControl', 'autoGear'],
  },
  gear(1, 'Só se nota na largada e no zerinho: mais curta, a arrancada é mais forte.'),
  gear(2, 'É a marcha do drift lento: mais curta, o motor segura o ângulo em giro mais alto.'),
  gear(3, 'É a marcha do drift rápido: mais curta, sobra força para manter o ângulo.'),
  gear(4, 'Aparece na reta e nas curvas mais rápidas do circuito.'),
  gear(5, 'Quase não é usada nestas pistas.'),
  {
    id: 'compoundFront',
    group: 'pneus',
    title: 'Pneu dianteiro',
    phrase: 'Pneu macio gruda, pneu duro escorrega.',
    feel: 'Com mais aderência na frente, o carro aceita mais curva. Do tipo 1 ao 3, quase 50% a mais no seco.',
    cost: 'Na chuva é o contrário: o semi-slick fica 25% pior que o de rua.',
    show: (p) => compounds(false)[p.compoundFront - 1].name.slice(4),
    choices: compounds(false),
    goodText: 'Esportivo no seco; Rua no molhado.',
    masks: [],
    simplified: `Só três níveis, com aderência estimada; o pneu não esquenta nem gasta. ${WET}`,
  },
  {
    id: 'compoundRear',
    group: 'pneus',
    title: 'Pneu traseiro',
    phrase: 'Decide quanta força a traseira segura antes de soltar.',
    feel: 'Mais aderência atrás pede mais motor para o mesmo drift: cerca de 87 cv com o tipo 1 e 119 cv com o 3.',
    cost: 'Aderência demais atrás com pouca potência: o drift não se mantém.',
    show: (p) => compounds(true)[p.compoundRear - 1].name.slice(4),
    choices: compounds(true),
    goodText: 'Rua, para a traseira soltar fácil; Esportivo depois.',
    masks: ['spinControl'],
    simplified: `Só três níveis, com aderência estimada; o pneu não esquenta nem gasta. ${WET}`,
  },
  {
    id: 'pressureFront',
    group: 'pneus',
    title: 'Pressão dianteira',
    phrase: 'Mais cheio na frente, o carro vira menos.',
    feel: 'Com 45 psi, o pneu responde mais devagar e o carro abre a curva. A aderência máxima quase não muda.',
    cost: 'Muito cheio, a frente escorrega para fora antes. Muito murcho, também segura um pouco menos.',
    show: (p) => `${nf(p.pressureFront)} psi`,
    step: 1,
    good: [28, 34],
    goodText: 'De 28 a 34 psi.',
    small: 'De 23 a 34 psi a diferença é pequena: você dificilmente vai sentir.',
    masks: [],
    simplified: PRESSURE,
  },
  {
    id: 'pressureRear',
    group: 'pneus',
    title: 'Pressão traseira',
    phrase: 'Bem mais pressão atrás, mais fácil escorregar.',
    feel: 'Acima de 38 psi a traseira solta um pouco antes. Com 45 psi, o carro arranca pior.',
    cost: 'Menos tração na saída de curva.',
    show: (p) => `${nf(p.pressureRear)} psi`,
    step: 1,
    good: [30, 38],
    goodText: 'De 30 a 38 psi.',
    small: 'De 23 a 38 psi a diferença é pequena: você dificilmente vai sentir.',
    masks: ['spinControl'],
    simplified: PRESSURE,
  },
  {
    id: 'steerLockDeg',
    group: 'direcao',
    title: 'Esterço máximo',
    phrase: 'Mais espaço para salvar um drift grande.',
    feel: 'Com 35° o carro só volta de drifts de até uns 44°. Com 50°, volta de até uns 55°.',
    cost: 'Muito esterço no teclado facilita corrigir demais e trocar de lado sem querer.',
    show: (p) => `${nf(p.steerLockDeg)}°`,
    step: 1,
    good: [45, 55],
    goodText: 'De 45° a 55°.',
    masks: ['driftSteer', 'angleLimit'],
  },
  {
    id: 'camberFrontDeg',
    group: 'direcao',
    title: 'Camber dianteiro',
    phrase: 'Inclina o topo da roda para dentro, para o pneu apoiar inteiro na curva.',
    feel: 'No ponto certo a frente segura mais: perto de −2° em curva sem drift e de −6° em drift. No máximo, uns 10%.',
    cost: 'Em excesso, a frente escorrega antes na curva comum e freia pior.',
    show: (p) => `${nf(p.camberFrontDeg, 1)}°`,
    step: 0.5,
    good: [-5, -3],
    goodText: 'De −5° a −3°.',
    masks: ['driftSteer'],
    simplified: 'O camber é um fator de aderência, sem temperatura nem desgaste do pneu.',
  },
  {
    id: 'camberRearDeg',
    group: 'direcao',
    title: 'Camber traseiro',
    phrase: 'Perto de zero, o pneu de trás empurra melhor.',
    feel: 'Só abaixo de −2° o carro começa a arrancar pior, e pouco.',
    cost: 'Muito negativo, perde tração.',
    show: (p) => `${nf(p.camberRearDeg, 2)}°`,
    step: 0.25,
    good: [-1.5, 0],
    goodText: 'De −1,5° a 0°.',
    small: 'De 0° até −2° o efeito é pequeno: você dificilmente vai sentir.',
    masks: ['spinControl'],
    simplified: 'O camber é um fator de aderência, sem temperatura nem desgaste do pneu.',
  },
  {
    id: 'casterDeg',
    group: 'direcao',
    title: 'Cáster',
    phrase: 'Inclina o eixo da direção, e ela volta sozinha para o lado certo.',
    feel: 'Com mais cáster as rodas se alinham mais rápido quando você solta. A diferença é de centésimos de segundo.',
    cost: 'No carro real, deixa o volante mais pesado. Aqui não há volante para sentir isso.',
    show: (p) => `${nf(p.casterDeg, 1)}°`,
    step: 0.5,
    good: [5, 8],
    goodText: 'De 5° a 8°.',
    small: 'O efeito é pequeno: aparece nas medidas, mas você dificilmente vai sentir.',
    masks: ['driftSteer', 'smoothing'],
    simplified: 'O jogo muda só a rapidez da volta. Não existe força no volante.',
  },
  {
    id: 'toeFrontDeg',
    group: 'direcao',
    title: 'Convergência dianteira',
    phrase: 'Pontas das rodas para fora (negativo): resposta mais viva ao começar a virar.',
    feel: 'A frente reage até 7% mais rápido, e só com pouco volante.',
    cost: 'Longe de zero, as rodas arrastam um pouco na reta.',
    show: (p) => `${nf(p.toeFrontDeg, 2)}° por roda`,
    step: 0.05,
    good: [-0.2, 0],
    goodText: 'De −0,20° a 0° por roda.',
    small: 'O efeito é pequeno: aparece nas medidas, mas você dificilmente vai sentir.',
    masks: ['driftSteer', 'smoothing'],
    simplified: 'O ângulo fica igual em todo o curso da suspensão.',
  },
  {
    id: 'toeRearDeg',
    group: 'direcao',
    title: 'Convergência traseira',
    phrase: 'Pontas das rodas para dentro (positivo) acalmam a traseira.',
    feel: 'Ao soltar o acelerador em curva sem drift, a traseira sai menos. No meio do drift não muda nada.',
    cost: 'Em excesso, a frente escorrega um pouco antes.',
    show: (p) => `${nf(p.toeRearDeg, 2)}° por roda`,
    step: 0.05,
    good: [0.05, 0.2],
    goodText: 'De 0,05° a 0,20° por roda.',
    small: 'O efeito é pequeno: aparece nas medidas, mas você dificilmente vai sentir.',
    masks: ['driftSteer'],
    simplified: 'O ângulo fica igual em todo o curso da suspensão.',
  },
  {
    id: 'ackermann',
    group: 'direcao',
    title: 'Ackermann',
    phrase: 'Quanto a roda de dentro vira mais que a de fora.',
    feel: 'Em 100%, as rodas da frente ficam 6,5° diferentes. O drift perde cerca de 1 km/h: é uma mudança discreta.',
    cost: 'Alto, uma das rodas arrasta e freia um pouco.',
    show: (p) => `${nf(p.ackermann * 100)}%`,
    step: 0.05,
    good: [0.3, 0.7],
    goodText: 'De 30% a 70%.',
    masks: ['driftSteer'],
    simplified: 'A diferença entre as rodas fica igual em todo o curso da suspensão.',
  },
  {
    id: 'springFront',
    group: 'suspensao',
    title: 'Mola dianteira',
    phrase: 'Mola dura reage rápido e perdoa menos.',
    feel: 'A carroceria inclina menos, e a frente escorrega antes da traseira.',
    cost: 'Dura demais na frente, o carro resiste a virar.',
    show: (p) => `${nf(p.springFront)} N/mm`,
    step: 1,
    good: [50, 85],
    goodText: 'De 50 a 85 N/mm.',
    masks: ['driftSteer'],
  },
  {
    id: 'springRear',
    group: 'suspensao',
    title: 'Mola traseira',
    phrase: 'Mais dura atrás, a traseira ajuda o carro a girar.',
    feel: 'A carroceria inclina menos, e a frente demora mais a escorregar.',
    cost: 'Dura demais, a traseira fica nervosa.',
    show: (p) => `${nf(p.springRear)} N/mm`,
    step: 1,
    good: [40, 65],
    goodText: 'De 40 a 65 N/mm.',
    masks: ['driftSteer', 'spinControl'],
  },
  {
    id: 'arbFront',
    group: 'suspensao',
    title: 'Barra dianteira',
    phrase: 'Barra estabilizadora: mais dura na frente segura a traseira.',
    feel: 'O carro empurra mais para fora da curva e fica mais calmo.',
    cost: 'Em excesso, ele sai de frente e resiste ao drift.',
    show: (p) => `${nf(p.arbFront)} N·m/°`,
    step: 10,
    good: [180, 320],
    goodText: 'De 180 a 320 N·m/°.',
    masks: ['driftSteer', 'spinControl'],
  },
  {
    id: 'arbRear',
    group: 'suspensao',
    title: 'Barra traseira',
    phrase: 'Barra estabilizadora: mais dura atrás solta a traseira.',
    feel: 'O carro gira com menos esforço: a traseira solta com 91% do pedal em vez de 98%.',
    cost: 'Menos tração na saída de curva.',
    show: (p) => `${nf(p.arbRear)} N·m/°`,
    step: 10,
    good: [120, 240],
    goodText: 'De 120 a 240 N·m/°.',
    masks: ['driftSteer', 'spinControl'],
  },
  {
    id: 'bumpZeta',
    group: 'suspensao',
    title: 'Amortecedor ao comprimir',
    phrase: 'Controla a pressa com que o peso chega em um lado.',
    feel: 'Mais duro, o peso muda de lado mais devagar: até 9% a mais de tempo. O peso final é o mesmo.',
    cost: 'Duro demais em piso ruim, o pneu perde contato.',
    show: (p) => `${nf(p.bumpZeta * 100)}% do crítico`,
    step: 0.05,
    good: [0.4, 0.55],
    goodText: 'De 40% a 55%.',
    masks: ['driftSteer'],
  },
  {
    id: 'reboundZeta',
    group: 'suspensao',
    title: 'Amortecedor ao esticar',
    phrase: 'Controla a pressa com que o peso sai de um lado.',
    feel: 'Mais duro, a carroceria volta mais devagar na troca de lado: até 20% a mais de tempo.',
    cost: 'Duro demais, a roda demora a descer e perde contato.',
    show: (p) => `${nf(p.reboundZeta * 100)}% do crítico`,
    step: 0.05,
    good: [0.65, 0.95],
    goodText: 'De 65% a 95%.',
    masks: ['driftSteer'],
  },
  {
    id: 'rideHeightMm',
    group: 'suspensao',
    title: 'Altura do carro',
    phrase: 'Mais baixo, menos balanço e menos folga.',
    feel: 'Baixo, menos peso muda de lado na curva: 28% por g em vez de 32%.',
    cost: 'Baixo e com mola mole, a suspensão bate no fim do curso.',
    show: (p) => `${nf(p.rideHeightMm)} mm`,
    step: 5,
    good: [110, 130],
    goodText: 'De 110 a 130 mm.',
    masks: [],
    simplified: 'Mudam o centro de gravidade e o curso. A geometria da suspensão fica fixa.',
  },
  {
    id: 'brakeBias',
    group: 'freios',
    title: 'Freio na frente',
    phrase: 'Quanto da freada fica nas rodas da frente.',
    feel: 'Com menos freio na frente, a traseira trava antes: com 50%, já a 70% do pedal.',
    cost: 'Muito freio atrás, o carro roda na freada.',
    show: (p) => `${nf(p.brakeBias * 100)}%`,
    step: 0.01,
    good: [0.66, 0.74],
    goodText: 'De 66% a 74%.',
    masks: ['abs'],
  },
  {
    id: 'handbrakeTorque',
    group: 'freios',
    title: 'Força do freio de mão',
    phrase: 'Alavanca que solta a traseira por um instante.',
    feel: 'Fraco, a traseira mal sai. Acima de 2400 N·m ela trava mais cedo, mas ganha pouco ângulo.',
    cost: 'Forte e longo, o carro perde velocidade.',
    show: (p) => `${nf(p.handbrakeTorque)} N·m`,
    step: 100,
    good: [2000, 2800],
    goodText: 'De 2.000 a 2.800 N·m.',
    masks: ['driftSteer'],
  },
  {
    id: 'massKg',
    group: 'peso',
    title: 'Peso com piloto',
    phrase: 'Carro pesado muda de ideia devagar.',
    feel: 'O mesmo drift pede mais motor: cerca de 82 cv com 1.000 kg e 120 cv com 1.600 kg.',
    cost: 'Mais peso, reação mais lenta. Menos peso, menos carga para o pneu grudar.',
    show: (p) => `${nf(p.massKg)} kg`,
    step: 10,
    good: [1150, 1350],
    goodText: 'De 1.150 a 1.350 kg.',
    masks: ['spinControl'],
  },
  {
    id: 'frontWeight',
    group: 'peso',
    title: 'Peso na frente',
    phrase: 'Onde está o peso decide quem escapa primeiro.',
    feel: 'Mais peso na frente, a frente escorrega um pouco antes. É uma mudança discreta.',
    cost: 'Mais peso na frente tira tração das rodas de trás.',
    show: (p) => `${nf(p.frontWeight * 100)}%`,
    step: 0.01,
    good: [0.5, 0.55],
    goodText: 'De 50% a 55%.',
    masks: ['driftSteer', 'spinControl'],
  },
];
/** Força com o turbo vazio (0 a 1) e tempo de enchimento (s), para o desenho. Um teste confere com a física. */
export const TURBO_CURVES: Record<TurboSize, { base: number; fill: number }> = {
  0: { base: 1, fill: 0.45 },
  1: { base: 0.7, fill: 0.3 },
  2: { base: 0.5, fill: 0.6 },
};
const TURBO_NAMES: Record<TurboSize, string> = { 0: 'Original', 1: 'Médio', 2: 'Grande' };
export const DIFFS: { id: DiffType; name: string }[] = [
  { id: 'open', name: 'Aberto' },
  { id: 'lsd', name: 'Autoblocante (LSD)' },
  { id: 'welded', name: 'Soldado' },
];

const BY_ID = new Map(PARAMS.map((p) => [p.id, p]));
export const paramInfo = (id: ParamId): ParamInfo => BY_ID.get(id)!;
export const describeValue = (id: ParamId, p: SetupParams): string => paramInfo(id).show(p);
/** Parâmetros diferentes entre dois ajustes, na ordem da tela. */
export const changesBetween = (a: SetupParams, b: SetupParams): ParamInfo[] =>
  PARAMS.filter((i) => a[i.id] !== b[i.id]);

/** Resumo para o HUD: os três itens principais, e quantos outros fogem do padrão. */
export function describeSetup(p: SetupParams): string {
  const main: ParamId[] = ['powerCv', 'camberFrontDeg', 'diff'];
  const others = changesBetween(BASE_SETUP, p).filter((i) => !main.includes(i.id)).length;
  return [
    describeValue('powerCv', p),
    `camber ${describeValue('camberFrontDeg', p)}`,
    describeValue('diff', p),
    ...(others ? [`mais ${others} ${others > 1 ? 'mudanças' : 'mudança'}`] : []),
  ].join(' · ');
}

export type RangedId = keyof typeof RANGES;
export const isRanged = (id: ParamId): id is RangedId => id in RANGES;

export interface BasicControl {
  id: 'potencia' | 'aderencia' | 'esterco' | 'equilibrio' | 'firmeza';
  title: string;
  phrase: string;
  feel: string;
  cost: string;
  /** Nome de cada ponta. */
  ends: [string, string];
  /** O que muda na descrição com a pista molhada. */
  wet?: Pick<BasicControl, 'phrase' | 'feel' | 'cost' | 'ends'>;
  /** Desenho que o acompanha. */
  picture: ParamId;
  touches: readonly ParamId[];
  steps: readonly [
    Partial<SetupParams>,
    Partial<SetupParams>,
    Partial<SetupParams>,
    Partial<SetupParams>,
    Partial<SetupParams>,
  ];
  masks: readonly AssistId[];
}
/** docs/discovery/setup-and-teaching.md, seção 3. A posição 3 é sempre o Equilibrado. */
export const BASICS: readonly BasicControl[] = [
  {
    id: 'potencia',
    title: 'Potência',
    phrase: 'Mais força para patinar, menos espaço para errar.',
    feel: 'A traseira solta com menos acelerador.',
    cost: 'Sobra menos margem no pedal, e é mais fácil rodar.',
    ends: ['Fraco', 'Forte'],
    picture: 'powerCv',
    touches: ['powerCv'],
    steps: [{ powerCv: 180 }, { powerCv: 220 }, { powerCv: 270 }, { powerCv: 350 }, { powerCv: 450 }],
    masks: ['spinControl', 'angleLimit'],
  },
  {
    id: 'aderencia',
    title: 'Aderência traseira',
    phrase: 'Quanto o pneu de trás segura antes de escorregar.',
    feel: 'Pouca aderência: a traseira solta fácil. Muita: precisa de mais motor para manter o drift. Da 3 para a 4 quase não muda.',
    cost: 'Pouca, o carro arranca pior. Muita, com pouca potência, o drift morre.',
    ends: ['Solta fácil', 'Gruda'],
    wet: {
      phrase: 'Na pista molhada, a ordem muda: o pneu que mais gruda no seco é o pior.',
      feel: 'Posições 1 a 4: quase iguais. Posição 5, com pneu Semi-slick: a traseira solta com bem menos acelerador.',
      cost: 'A posição 5 arranca pior e deixa menos margem no pedal.',
      ends: ['Pneu de rua', 'Semi-slick'],
    },
    picture: 'compoundRear',
    touches: ['compoundRear', 'pressureRear'],
    steps: [
      { compoundRear: 1, pressureRear: 36 },
      { compoundRear: 2, pressureRear: 44 },
      { compoundRear: 2, pressureRear: 32 },
      { compoundRear: 2, pressureRear: 30 },
      { compoundRear: 3, pressureRear: 30 },
    ],
    masks: ['spinControl'],
  },
  {
    id: 'esterco',
    title: 'Ângulo de esterço',
    phrase: 'Quanto as rodas da frente conseguem virar.',
    feel: 'Com mais esterço, dá para salvar drifts maiores antes de rodar.',
    cost: 'Muito esterço no teclado facilita corrigir demais.',
    ends: ['Pouco', 'Muito'],
    picture: 'steerLockDeg',
    touches: ['steerLockDeg', 'ackermann'],
    steps: [
      { steerLockDeg: 40, ackermann: 0.7 },
      { steerLockDeg: 45, ackermann: 0.55 },
      { steerLockDeg: 50, ackermann: 0.4 },
      { steerLockDeg: 55, ackermann: 0.3 },
      { steerLockDeg: 62, ackermann: 0.2 },
    ],
    masks: ['driftSteer', 'angleLimit'],
  },
  {
    id: 'equilibrio',
    title: 'Equilíbrio',
    phrase: 'Decide qual ponta do carro escorrega primeiro, pelas barras estabilizadoras.',
    feel: 'Para o lado da frente, o carro empurra para fora. Para o lado da traseira, ele gira fácil.',
    cost: 'Muito solto, perde tração na saída. Muito preso, resiste ao drift.',
    ends: ['Preso', 'Solto'],
    picture: 'arbRear',
    touches: ['arbFront', 'arbRear'],
    steps: [
      { arbFront: 380, arbRear: 110 },
      { arbFront: 320, arbRear: 150 },
      { arbFront: 260, arbRear: 190 },
      { arbFront: 220, arbRear: 230 },
      { arbFront: 180, arbRear: 270 },
    ],
    masks: ['driftSteer', 'spinControl'],
  },
  {
    id: 'firmeza',
    title: 'Firmeza',
    phrase: 'Molas macias ou duras nas quatro rodas.',
    feel: 'Duras: a carroceria inclina menos e responde antes. Macias: o peso muda de lado mais devagar.',
    cost: 'Duro perdoa menos. Macio balança mais na troca de lado.',
    ends: ['Macio', 'Duro'],
    picture: 'springFront',
    touches: ['springFront', 'springRear'],
    steps: [
      { springFront: 50, springRear: 38 },
      { springFront: 62, springRear: 46 },
      { springFront: 75, springRear: 55 },
      { springFront: 88, springRear: 65 },
      { springFront: 105, springRear: 78 },
    ],
    masks: ['driftSteer'],
  },
];
/** Posição de 1 a 5, ou 0 quando o valor veio do Avançado e não bate com nenhuma. */
export const basicStep = (c: BasicControl, p: SetupParams): number =>
  c.steps.findIndex((s) => c.touches.every((id) => s[id] === p[id])) + 1;
/** Posição mais próxima, para o controle deslizante ter onde ficar. */
export function nearestStep(c: BasicControl, p: SetupParams): number {
  const far = c.steps.map((s) => c.touches.reduce((sum, t) => sum + distance(t, s, p), 0));
  return far.indexOf(Math.min(...far)) + 1;
}
const distance = (id: ParamId, a: Partial<SetupParams>, b: SetupParams): number => {
  const [lo, hi] = isRanged(id) ? RANGES[id] : [1, 3];
  return Math.abs((a[id] as number) - (b[id] as number)) / (hi - lo);
};

export const ASSIST_NAMES: Record<AssistId, string> = {
  driftSteer: 'Contraesterço',
  spinControl: 'Controle de giro',
  angleLimit: 'Limite de ângulo',
  smoothing: 'Suavização da entrada',
  abs: 'ABS',
  autoGear: 'Câmbio automático',
};

/** docs/PHYSICS_SPEC.md, seção 10. */
export const SIMPLIFICATIONS: readonly string[] = [
  'Pressão do pneu: medida em um pneu esportivo só, de 33 a 45 psi. Abaixo disso, é estimativa, e o pneu não esquenta.',
  'Camber: um fator de aderência, com o melhor ponto quando a roda se inclina 2,5° para o lado da força.',
  'Molhado: igual na pista toda. As poças são só visuais e não mudam a aderência. Sem aquaplanagem nem trilho seco. O atrito de cada pneu é uma estimativa.',
  'Altura: muda o centro de gravidade e o curso; a geometria da suspensão fica fixa.',
  'Convergência e Ackermann: iguais em todo o curso da suspensão.',
  'Volta da direção: muda a rapidez, não uma força no volante.',
  'Diferencial LSD: bloqueio fixo de 60% acelerando e 42% no freio-motor.',
  'Sem temperatura nem desgaste do pneu, sem peso separado das rodas, sem apoio do ar e sem torção do chassi.',
  'Turbo: o Médio e o Grande atrasam a força, com tempos estimados. No Original, ele existe só no som.',
];
