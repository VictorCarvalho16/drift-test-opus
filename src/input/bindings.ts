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

/** Teclas por posição física (`KeyboardEvent.code`): iguais em ABNT2 e teclado americano. Sem Ctrl, Alt ou Shift. */
export const DEFAULT_BINDINGS: Record<Action, readonly string[]> = {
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
