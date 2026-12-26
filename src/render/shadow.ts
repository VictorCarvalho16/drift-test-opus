import * as T from 'three/webgpu';

const UP = new T.Vector3(0, 1, 0);
const ORIGIN = new T.Vector3();

/**
 * Leva o centro da sombra ao ponto mais próximo que cai num número inteiro de texels, visto da luz.
 * Assim, com o carro andando, cada objeto parado ocupa sempre os mesmos texels e a borda não treme.
 */
export function shadowCenter(
  at: T.Vector3,
  light: T.Vector3,
  half: { x: number; y: number },
  texels: number,
): T.Vector3 {
  const view = new T.Matrix4().lookAt(light, ORIGIN, UP);
  const right = new T.Vector3();
  const up = new T.Vector3();
  const back = new T.Vector3();
  view.extractBasis(right, up, back);
  const snap = (axis: T.Vector3, size: number): number => {
    const step = (size * 2) / texels;
    return Math.round(at.dot(axis) / step) * step;
  };
  const x = snap(right, half.x);
  const y = snap(up, half.y);
  const z = at.dot(back);
  return at.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(back, z);
}
