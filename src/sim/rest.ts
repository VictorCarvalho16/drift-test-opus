import { degToRad, type CarSnapshot, type Pose, type SetupParams } from '../contracts';
import { CAR, cgHeight } from './spec';

/** Ângulo de uma roda dianteira: mistura entre paralelo (0) e Ackermann completo (1). */
export function wheelSteer(d: number, side: 1 | -1, ackermann: number): number {
  if (Math.abs(d) < 1e-4) return d;
  const ideal = Math.atan(1 / (1 / Math.tan(d) - (side * CAR.track) / 2 / CAR.wheelbase));
  const full = Math.abs(ideal - d) > 1 ? d : ideal;
  return d + (full - d) * ackermann;
}

/** Inclinação da roda pelo ajuste e pelo esterço, sem a rolagem da carroceria (rad; topo para fora é positivo). */
export function wheelCamber(setup: SetupParams, front: boolean, side: 1 | -1, steer: number): number {
  const fixed = degToRad(front ? setup.camberFrontDeg : setup.camberRearDeg);
  if (!front) return fixed;
  return fixed + CAR.kpi * (1 - Math.cos(steer)) + side * degToRad(setup.casterDeg) * Math.sin(steer);
}

/** Convergência de uma roda com o volante reto (rad). */
export const wheelToe = (setup: SetupParams, front: boolean, side: 1 | -1): number =>
  -side * degToRad(front ? setup.toeFrontDeg : setup.toeRearDeg);

/**
 * Carro parado em chão plano com este ajuste, sem simular. O meio do entre-eixos fica em `at`: mudar a
 * distribuição de peso não arrasta o carro. Escreve em `out` só o que se vê.
 */
export function restPose(out: CarSnapshot, setup: SetupParams, at: Pose, steer = 0): void {
  // Do meio do entre-eixos até o centro de gravidade
  const back = CAR.wheelbase * (setup.frontWeight - 0.5);
  out.position.x = at.x + Math.sin(at.heading) * back;
  out.position.y = cgHeight(setup);
  out.position.z = at.z + Math.cos(at.heading) * back;
  Object.assign(out.rotation, { x: 0, y: Math.sin(at.heading / 2), z: 0, w: Math.cos(at.heading / 2) });
  out.heading = at.heading;
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const front = i < 2;
    const w = out.wheels[i];
    w.steer = wheelToe(setup, front, side) + (front ? wheelSteer(steer, side, setup.ackermann) : 0);
    w.camber = wheelCamber(setup, front, side, w.steer);
    w.travel = w.spin = 0;
    w.contact = true;
  }
}
