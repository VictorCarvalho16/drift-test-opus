import { type CarSnapshot, type Pose, type RawControls } from '../src/contracts';
import { RouteLine } from '../src/modes/route';
import { RoutePilot, type Turn } from '../src/modes/lessons/route-pilot';
import { FAROL } from '../src/world';

/**
 * Percurso repetível da cena C (VIS-00, RF-06): o Cotovelo do Farol em drift, no molhado.
 * Valores achados por busca na simulação, com o ajuste de fábrica e as ajudas das demonstrações.
 */
export const WET_ROUTE = { from: 120, to: 232, speed: 13, gear: 2 } as const;
const TURN: Turn = {
  side: 1,
  at: 149.29,
  hand: 0.21,
  angle: 37.4,
  gain: 1.24,
  speed: 11.19,
  drag: 3.19,
  inner: 3.87,
  look: 1.26,
};

export function wetRoute(): {
  start: Pose;
  control(car: CarSnapshot, out: RawControls): boolean;
} {
  const start = new RouteLine(FAROL.route!).pose(WET_ROUTE.from);
  const pilot = new RoutePilot(FAROL, [TURN], WET_ROUTE.to, () => false);
  return { start, control: (car, out) => pilot.control(car, out) };
}
