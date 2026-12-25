export type HoldAction =
  | 'throttle'
  | 'halfThrottle'
  | 'brake'
  | 'left'
  | 'right'
  | 'handbrake'
  | 'clutch'
  | 'lookLeft'
  | 'lookRight'
  | 'lookBack';
export type TapAction = 'shiftUp' | 'shiftDown' | 'reset' | 'camera' | 'lab' | 'telemetry' | 'mute' | 'pause';
export type Action = HoldAction | TapAction;
export type Bindings = Record<Action, readonly string[]>;

/** Teclas por posição física (`KeyboardEvent.code`): iguais em ABNT2 e teclado americano. Sem Ctrl, Alt ou Shift. */
export const DEFAULT_BINDINGS: Bindings = {
  throttle: ['KeyW', 'ArrowUp'],
  halfThrottle: ['KeyE'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space', 'KeyN'],
  clutch: ['KeyL'],
  lookLeft: ['KeyZ'],
  lookRight: ['KeyX'],
  lookBack: ['KeyB'],
  shiftDown: ['KeyJ'],
  shiftUp: ['KeyK'],
  reset: ['KeyR'],
  camera: ['KeyC'],
  lab: ['KeyO'],
  telemetry: ['KeyT'],
  mute: ['KeyM'],
  pause: ['KeyP', 'Escape'],
};
export const TAPS: readonly TapAction[] = [
  'shiftUp',
  'shiftDown',
  'reset',
  'camera',
  'lab',
  'telemetry',
  'mute',
  'pause',
];
/** Botões do gamepad com `mapping: "standard"`. */
export const PAD_TAPS: Partial<Record<number, TapAction>> = {
  1: 'shiftUp',
  2: 'shiftDown',
  3: 'camera',
  8: 'reset',
  9: 'pause',
  12: 'lab',
  13: 'telemetry',
};

/** Nome de cada ação na tela de controles, na ordem em que aparece. */
export const ACTION_NAMES: Record<Action, string> = {
  throttle: 'Acelerar',
  halfThrottle: 'Meio acelerador (55%)',
  brake: 'Frear; parado, dá ré',
  left: 'Virar à esquerda',
  right: 'Virar à direita',
  handbrake: 'Freio de mão',
  clutch: 'Embreagem',
  shiftDown: 'Marcha −',
  shiftUp: 'Marcha +',
  lookLeft: 'Olhar à esquerda',
  lookRight: 'Olhar à direita',
  lookBack: 'Olhar para trás',
  reset: 'Voltar à largada',
  camera: 'Trocar câmera',
  lab: 'Ajustes do carro',
  telemetry: 'Detalhes dos pneus',
  mute: 'Ligar e desligar o som',
  pause: 'Pausar',
};
export const ACTIONS = Object.keys(ACTION_NAMES) as Action[];
/** Teclas por ação na tela de controles. */
export const SLOTS = 2;

const LABELS: Record<string, string> = {
  Space: 'Espaço',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Enter: 'Enter',
  Backspace: 'Apagar',
  Escape: 'Esc',
  Semicolon: 'Ç ou ;',
  IntlRo: '/',
  IntlBackslash: '\\ (à esquerda)',
  Comma: ',',
  Period: '.',
  Slash: '/ ou ;',
  Quote: '~ ou aspas',
  BracketLeft: '´ ou [',
  BracketRight: '[ ou ]',
  Backslash: '] ou \\',
  Minus: '-',
  Equal: '=',
  Backquote: "' ou `",
};
export const keyLabel = (code: string): string =>
  LABELS[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

/** Teclas que o navegador ou o sistema usam: não podem dirigir. Esc sempre pausa. */
export const allowedKey = (code: string): boolean =>
  code !== '' &&
  !/^(Control|Alt|Meta|Shift|OS|F\d+$|Tab|CapsLock|Escape|Fn|ContextMenu|Unidentified)/.test(code);

/** Quem já usa esta tecla, fora a própria ação. */
export const ownerOf = (b: Bindings, code: string, except: Action): Action | null =>
  ACTIONS.find((a) => a !== except && b[a].includes(code)) ?? null;

/**
 * Põe a tecla na posição pedida. Se outra ação usa a tecla, as duas trocam: a outra fica com a tecla antiga daqui,
 * para nenhuma ação perder a única tecla que tinha.
 */
export function assignKey(b: Bindings, action: Action, slot: number, code: string): Bindings {
  const old = b[action][slot];
  const owner = ownerOf(b, code, action);
  const mine = b[action].filter((c) => c !== code);
  const at = Math.min(slot, mine.length);
  mine.splice(at, old !== undefined && mine[at] === old ? 1 : 0, code);
  const next: Record<Action, readonly string[]> = { ...b, [action]: mine.slice(0, SLOTS) };
  if (owner)
    next[owner] =
      old && old !== 'Escape'
        ? b[owner].map((c) => (c === code ? old : c))
        : b[owner].filter((c) => c !== code);
  if (!next.pause.includes('Escape')) next.pause = [...next.pause.slice(0, SLOTS - 1), 'Escape'];
  return next;
}
/** Ações que ficaram sem tecla nenhuma. */
export const unbound = (b: Bindings): Action[] => ACTIONS.filter((a) => b[a].length === 0);

/** O que cada botão faz em um controle com `mapping: "standard"`. */
export const PAD_HELP: [string, string][] = [
  ['Gatilho direito (RT ou R2)', 'Acelerar, tanto quanto você apertar'],
  ['Gatilho esquerdo (LT ou L2)', 'Frear, tanto quanto você apertar; parado, dá ré'],
  ['Analógico esquerdo', 'Virar'],
  ['A ou ✕', 'Freio de mão'],
  ['LB ou L1', 'Embreagem'],
  ['X e B, ou □ e ○', 'Marcha − e +'],
  ['Y ou △', 'Trocar câmera'],
  ['Analógico direito', 'Olhar para os lados; apertar olha para trás'],
  ['View ou Create', 'Voltar à largada'],
  ['Menu ou Options', 'Pausar'],
  ['Direcional para cima', 'Ajustes do carro'],
  ['Direcional para baixo', 'Detalhes dos pneus'],
  ['No menu: direcional ou analógico', 'Andar pelos itens; para os lados, mudar o valor'],
  ['No menu: A ou ✕', 'Escolher'],
  ['No menu: B ou ○', 'Voltar a dirigir'],
  ['No menu: LB e RB, ou L1 e R1', 'Trocar de aba'],
];
