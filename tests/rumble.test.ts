import { describe, expect, test } from 'vitest';
import { createSnapshot, type CarSnapshot } from '../src/contracts';
import { Rumble } from '../src/input';

interface Call {
  type: string;
  strongMagnitude: number;
  weakMagnitude: number;
  leftTrigger?: number;
  rightTrigger?: number;
}
function rig(effects = ['dual-rumble']) {
  const calls: Call[] = [];
  let resets = 0;
  const vibrationActuator = {
    effects,
    playEffect: (type: string, p: Omit<Call, 'type'>) => {
      calls.push({ type, ...p });
      return Promise.resolve();
    },
    reset: () => {
      resets++;
      return Promise.resolve();
    },
  };
  const rumble = new Rumble(() => ({ vibrationActuator }) as unknown as Gamepad);
  rumble.strength = 1;
  return { rumble, calls, resets: () => resets };
}
const calm = (): CarSnapshot => createSnapshot();
function sliding(): CarSnapshot {
  const s = createSnapshot();
  s.input.throttle = 1;
  for (const w of s.wheels.slice(2))
    Object.assign(w, { peakUse: 2.5, slipSpeed: 8, load: 4000, slipRatio: 0.9 });
  return s;
}
function crash(speed: number, cone = false): CarSnapshot {
  const s = createSnapshot();
  Object.assign(s.body, { hits: 1, hitSpeed: speed, hitCone: cone });
  return s;
}

describe('vibração do controle', () => {
  test('andando sem escorregar, fica quieto', () => {
    const { rumble, calls } = rig();
    for (let t = 0; t < 2000; t += 16) rumble.update(calm(), 0, true, t);
    expect(calls).toHaveLength(0);
  });
  test('traseira escorregando vibra o motor leve, em comandos espaçados', () => {
    const { rumble, calls } = rig();
    for (let t = 0; t < 1000; t += 10) rumble.update(sliding(), 0, true, t);
    expect(calls[0].weakMagnitude).toBeGreaterThan(0.3);
    expect(calls[0].weakMagnitude).toBeGreaterThan(calls[0].strongMagnitude);
    expect(calls.length).toBeLessThanOrEqual(13);
  });
  test('batida forte vibra mais que cone, na hora, e some', () => {
    const peak = (s: CarSnapshot): number => {
      const { rumble, calls } = rig();
      rumble.update(calm(), 0, true, 0);
      for (let t = 10; t < 1000; t += 10) rumble.update(s, 0, true, t);
      expect(calls.at(-1)!.strongMagnitude).toBeLessThan(calls[0].strongMagnitude);
      expect(calls.length).toBeLessThan(6);
      return calls[0].strongMagnitude;
    };
    expect(peak(crash(14))).toBeCloseTo(1, 1);
    expect(peak(crash(14))).toBeGreaterThan(peak(crash(3)));
    expect(peak(crash(3))).toBeGreaterThan(peak(crash(14, true)));
  });
  test('menu aberto para uma vez; batida de antes não volta depois', () => {
    const { rumble, calls, resets } = rig();
    rumble.update(crash(14), 0, true, 0);
    for (let t = 16; t < 200; t += 16) rumble.update(crash(14), 0, false, t);
    expect(resets()).toBe(1);
    rumble.update(crash(14), 0, true, 216);
    expect(calls).toHaveLength(1);
  });
  test('desligada não vibra, e a força escala o efeito', () => {
    const { rumble, calls } = rig();
    rumble.strength = 0;
    rumble.update(sliding(), 0, true, 0);
    rumble.sample();
    expect(calls).toHaveLength(0);
    rumble.strength = 0.5;
    rumble.update(sliding(), 0, true, 100);
    rumble.strength = 1;
    rumble.update(sliding(), 0, true, 300);
    expect(calls[0].weakMagnitude).toBeCloseTo(calls[1].weakMagnitude / 2, 5);
  });
  test('a amostra de Opções não é cortada pelo menu aberto', () => {
    const { rumble, calls, resets } = rig();
    rumble.sample();
    rumble.update(calm(), 0, false, 16);
    expect(calls).toHaveLength(1);
    expect(resets()).toBe(0);
  });
  test('gatilhos só vibram no controle que os tem', () => {
    const plain = rig();
    plain.rumble.update(sliding(), 0.5, true, 0);
    expect(plain.calls[0]).toMatchObject({ type: 'dual-rumble' });
    expect(plain.calls[0].rightTrigger).toBeUndefined();
    const xbox = rig(['dual-rumble', 'trigger-rumble']);
    xbox.rumble.update(sliding(), 0.5, true, 0);
    expect(xbox.calls[0].type).toBe('trigger-rumble');
    expect(xbox.calls[0].rightTrigger).toBeGreaterThan(0.3);
    expect(xbox.calls[0].leftTrigger).toBeGreaterThan(0.3);
  });
  test('controle sem vibração não quebra nada', () => {
    const rumble = new Rumble(() => ({}) as Gamepad);
    expect(rumble.available).toBe(false);
    rumble.update(sliding(), 0, true, 0);
    rumble.sample();
    rumble.stop();
  });
});
