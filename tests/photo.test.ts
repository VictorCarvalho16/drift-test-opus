import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { photoName } from '../src/app/photo';
import { decode } from '../src/app/storage';
import { neutralControls, PHOTO_ZOOM, stillFly, type BoxDef } from '../src/contracts';
import { DEFAULT_BINDINGS, Input } from '../src/input';
import { FLY_HEIGHT, FLY_RANGE, FreeCamera } from '../src/render/free-camera';

const car = new Vector3(0, 0.5, 0);
/** Atrás do carro, olhando para ele, como a câmera do jogo. */
function camera(x = 0, y = 1.8, z = -5): PerspectiveCamera {
  const c = new PerspectiveCamera(60, 16 / 9, 0.15, 2000);
  c.position.set(x, y, z);
  c.lookAt(0, 0.5, 0);
  return c;
}
const looking = (c: PerspectiveCamera): Vector3 => c.getWorldDirection(new Vector3());
const run = (f: FreeCamera, c: Partial<ReturnType<typeof stillFly>>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) f.update({ ...stillFly(), ...c }, 1 / 60);
};

describe('câmera livre', () => {
  it('começa no mesmo quadro da câmera do jogo', () => {
    const c = camera(3, 2, -4);
    const [at, dir, fov] = [c.position.clone(), looking(c), c.fov];
    new FreeCamera(c, car, []).update(stillFly(), 1 / 60);
    expect(c.position.distanceTo(at)).toBe(0);
    expect(looking(c).distanceTo(dir)).toBeLessThan(1e-6);
    expect(c.fov).toBe(fov);
  });
  it('a do alto também: olha para baixo com a frente da pista para cima', () => {
    const c = camera();
    c.position.set(0, 34, -0.01);
    c.up.set(0, 0, 1);
    c.lookAt(0, 0, 0);
    new FreeCamera(c, car, []);
    expect(looking(c).y).toBeLessThan(-0.99);
    // O alto da imagem continua apontando para +Z
    expect(new Vector3(0, 1, 0).applyQuaternion(c.quaternion).z).toBeGreaterThan(0.99);
  });
  it('anda para onde o comando diz, pelo chão', () => {
    const c = camera();
    const f = new FreeCamera(c, car, []);
    run(f, { right: 1 }, 0.5);
    // Olhando para +Z, a direita é −X
    expect(c.position.x).toBeLessThan(-0.5);
    expect(c.position.y).toBeCloseTo(1.8);
    run(f, { up: 1 }, 0.5);
    expect(c.position.y).toBeGreaterThan(2.3);
    const { z } = c.position;
    run(f, { forward: 1 }, 0.5);
    expect(c.position.z).toBeGreaterThan(z + 0.5);
  });
  it('não sai de perto do carro, do chão nem do teto', () => {
    const c = camera();
    const f = new FreeCamera(c, car, []);
    run(f, { forward: -1, up: -1 }, 20);
    expect(Math.hypot(c.position.x, c.position.z)).toBeCloseTo(FLY_RANGE, 3);
    expect(c.position.y).toBe(FLY_HEIGHT[0]);
    run(f, { up: 1, pitch: 1 }, 20);
    expect(c.position.y).toBe(FLY_HEIGHT[1]);
    // Olhando quase para cima, a imagem não vira de ponta-cabeça
    expect(new Vector3(0, 1, 0).applyQuaternion(c.quaternion).y).toBeGreaterThan(0);
  });
  it('desliza na parede sem atravessar, passa por cima da mureta e sai se começou encostada', () => {
    const wall: BoxDef = { x: 0, z: -10, w: 40, d: 1, h: 8, heading: 0, kind: 'building' };
    const c = camera();
    run(new FreeCamera(c, car, [wall]), { forward: -1, right: 1 }, 2);
    expect(c.position.z).toBeGreaterThan(-9.25);
    expect(c.position.x).toBeLessThan(-3);
    const over = camera();
    run(new FreeCamera(over, car, [{ ...wall, h: 1 }]), { forward: -1 }, 2);
    expect(over.position.z).toBeLessThan(-11);
    const stuck = camera(0, 1.8, -9.4);
    run(new FreeCamera(stuck, car, [wall]), { forward: 1 }, 1);
    expect(stuck.position.z).toBeGreaterThan(-8);
  });
  it('o zoom fica na faixa, e só avisa mudança quando algo mudou', () => {
    const f = new FreeCamera(camera(), car, []);
    expect(f.update(stillFly(), 0.1)).toBe(false);
    f.zoom = 99;
    expect(f.zoom).toBeCloseTo(PHOTO_ZOOM[1]);
    f.zoom = 0;
    expect(f.zoom).toBeCloseTo(PHOTO_ZOOM[0]);
    expect(f.update(stillFly(), 0.1)).toBe(true);
    expect(f.update(stillFly(), 0.1)).toBe(false);
    f.drag(10, 0, 720);
    expect(f.update(stillFly(), 0.1)).toBe(true);
  });
  it('arrastar leva a cena junto com o ponteiro', () => {
    const c = camera();
    const f = new FreeCamera(c, car, []);
    c.updateMatrixWorld();
    const before = car.clone().project(c).x;
    f.drag(72, 0, 720);
    c.updateMatrixWorld();
    // 72 px em 720 de altura: um quinto da meia altura, dividido pela proporção da tela
    expect(car.clone().project(c).x - before).toBeCloseTo((0.2 * 9) / 16, 1);
  });
});

describe('comandos do modo foto', () => {
  type Handler = (e: Partial<KeyboardEvent>) => void;
  function keyboard(): { input: Input; press: (code: string, down?: boolean) => void; taps: string[] } {
    const on: Record<string, Handler> = {};
    const taps: string[] = [];
    const target = { addEventListener: (n: string, f: Handler) => (on[n] = f) } as unknown as Window;
    const input = new Input(
      (a) => taps.push(a),
      () => {},
      target,
    );
    input.onPhoto = (a) => taps.push(`foto:${a}`);
    return {
      input,
      taps,
      press: (code, down = true) =>
        on[down ? 'keydown' : 'keyup']({ code, target: null, preventDefault: () => {} }),
    };
  }
  function pad(): { buttons: { pressed: boolean; value: number }[]; axes: number[] } {
    const p = {
      connected: true,
      mapping: 'standard',
      id: 'teste',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    vi.stubGlobal('navigator', { getGamepads: () => [p] });
    return p;
  }
  // O jogo só roda no navegador; aqui não há DOM
  vi.stubGlobal('Element', Function);
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('Element', Function);
  });

  it('as teclas movem a câmera e não chegam ao carro, mesmo se foram trocadas', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const { input, press, taps } = keyboard();
    const raw = neutralControls();
    input.setBindings({ ...DEFAULT_BINDINGS, photo: ['KeyW'], throttle: ['KeyG'] });
    input.flying = true;
    press('KeyW');
    press('ArrowLeft');
    input.poll(raw);
    expect(input.fly).toEqual({ ...stillFly(), forward: 1, yaw: 1 });
    expect(raw).toEqual(neutralControls());
    press('KeyW', false);
    input.poll(raw);
    expect(input.fly.forward).toBe(0);
    for (const k of ['KeyG', 'KeyH', 'KeyR', 'KeyP', 'Escape']) press(k);
    expect(taps).toEqual(['foto:save', 'foto:hide', 'foto:exit', 'foto:exit']);
  });
  it('a tecla de foto vale dirigindo e com o menu aberto', () => {
    const { input, press, taps } = keyboard();
    press('KeyF');
    input.driving = true;
    press('KeyF');
    expect(taps).toEqual(['photo', 'photo']);
  });
  it('gatilho e analógico segurados ao entrar esperam soltar; depois sobem e andam', () => {
    const p = pad();
    const { input, taps } = keyboard();
    const raw = neutralControls();
    input.driving = true;
    p.buttons[7] = { pressed: true, value: 1 };
    p.axes[0] = 1;
    input.poll(raw);
    expect(raw.throttle).toBe(1);
    input.flying = true;
    input.poll(raw);
    expect(input.fly).toEqual(stillFly());
    p.buttons[7] = { pressed: false, value: 0 };
    p.axes[0] = 0;
    input.poll(raw);
    p.buttons[7] = { pressed: true, value: 1 };
    p.axes = [1, -1, 1, 0];
    input.poll(raw);
    expect(input.fly).toEqual({ right: 1, up: 1, forward: 1, yaw: -1, pitch: 0, zoom: 0 });
    p.buttons[0] = { pressed: true, value: 1 };
    input.poll(raw);
    input.poll(raw);
    expect(taps).toEqual(['foto:save']);
  });
});

it('dados salvos antes do modo foto: ganha a tecla F, a não ser que ela já tenha dona', () => {
  const old = Object.fromEntries(Object.entries(DEFAULT_BINDINGS).filter(([a]) => a !== 'photo'));
  expect(decode(JSON.stringify({ bindings: old })).bindings.photo).toEqual(['KeyF']);
  const taken = decode(JSON.stringify({ bindings: { ...old, mute: ['KeyF'] } })).bindings;
  expect([taken.mute, taken.photo]).toEqual([['KeyF'], []]);
});

it('o nome do arquivo tem data e hora', () => {
  expect(photoName(new Date(2026, 0, 5, 7, 8, 9))).toBe('porto-jacui-2026-01-05-07h08m09.png');
});
