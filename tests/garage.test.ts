import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import {
  BASE_SETUP,
  createSnapshot,
  neutralInput,
  RANGES,
  type ParamId,
  type SetupParams,
} from '../src/contracts';
import { SHOTS, shotFor } from '../src/render/garage';
import { CAR, restPose, Simulation } from '../src/sim';
import { partCaption } from '../src/ui/showroom';
import { PATIO } from '../src/world';

beforeAll(() => RAPIER.init());

describe('carro parado da garagem', () => {
  const setups: Partial<SetupParams>[] = [
    {},
    { camberFrontDeg: -8, camberRearDeg: -3, toeFrontDeg: 0.5, toeRearDeg: -0.2 },
    { rideHeightMm: 90, frontWeight: 0.6 },
    { rideHeightMm: 150, frontWeight: 0.45, massKg: 1600 },
  ];
  test.each(setups)('fica como a física deixa o carro em repouso: %o', (change) => {
    const setup = { ...BASE_SETUP, ...change };
    const pose = { x: 3, z: -40, heading: 0.7 };
    const rest = createSnapshot();
    restPose(rest, setup, pose);
    // A simulação recebe a posição do centro de gravidade; a garagem, a do meio do entre-eixos
    const sim = new Simulation(RAPIER, PATIO, setup, { ...rest.position, heading: pose.heading });
    const real = createSnapshot();
    for (let i = 0; i < 480; i++) sim.step({ ...neutralInput(), brake: 1 });
    sim.read(real);
    sim.dispose();
    for (const k of ['x', 'y', 'z'] as const) expect(rest.position[k]).toBeCloseTo(real.position[k], 1.7);
    rest.wheels.forEach((w, i) => {
      expect(w.steer).toBeCloseTo(real.wheels[i].steer, 3);
      expect(w.camber).toBeCloseTo(real.wheels[i].camber, 2);
      expect(Math.abs(real.wheels[i].travel)).toBeLessThan(0.01);
    });
  });

  test('mudar a distribuição de peso não arrasta o carro', () => {
    const middle = (frontWeight: number): number => {
      const s = createSnapshot();
      restPose(s, { ...BASE_SETUP, frontWeight }, { x: 0, z: 0, heading: 0 });
      return s.position.z + CAR.wheelbase * (0.5 - frontWeight);
    };
    expect(middle(0.45)).toBeCloseTo(0);
    expect(middle(0.6)).toBeCloseTo(0);
  });

  test('com o volante virado, o Ackermann separa as rodas da frente', () => {
    const s = createSnapshot();
    const gap = (ackermann: number): number => {
      restPose(s, { ...BASE_SETUP, ackermann, toeFrontDeg: 0 }, { x: 0, z: 0, heading: 0 }, 0.8);
      return s.wheels[0].steer - s.wheels[1].steer;
    };
    expect(gap(0)).toBeCloseTo(0);
    expect(gap(1)).toBeGreaterThan(0.1);
  });
});

describe('vistas e legendas', () => {
  const ids = Object.keys(BASE_SETUP) as ParamId[];
  test('todo ajuste tem peça em destaque e nome', () => {
    expect(Object.keys(RANGES).every((id) => ids.includes(id as ParamId))).toBe(true);
    for (const id of ids) {
      expect(SHOTS[id].parts.length, id).toBeGreaterThan(0);
      expect(partCaption([id]).name, id).not.toBe('');
    }
  });
  test('ajustes nas duas pontas mostram as duas peças; no mesmo lugar, mantêm a vista', () => {
    const bars = shotFor(['arbRear', 'arbFront']);
    expect(bars.parts).toEqual(['barraT', 'barraD']);
    expect(bars.at[2]).toBe(0);
    expect(shotFor(['steerLockDeg', 'ackermann']).yaw).toBe(SHOTS.steerLockDeg.yaw);
    expect(shotFor([]).parts).toEqual([]);
    expect(partCaption(['compoundRear', 'pressureRear']).name).toBe('Pneus de trás');
  });
});
