import * as T from 'three/webgpu';
import {
  color,
  dot,
  max,
  mix,
  mx_fractal_noise_float,
  normalize,
  positionWorld,
  pow,
  smoothstep,
  vec3,
} from 'three/tsl';

/** Direção do sol: baixo, sobre o mar, à frente e à direita de quem larga. */
export const SUN = new T.Vector3(-0.72, 0.24, 0.66).normalize();
export const HORIZON = '#f0b077';

function skyColor(withSun: boolean) {
  const dir = normalize(positionWorld);
  const up = max(dir.y, 0);
  const toSun = max(dot(dir, vec3(SUN.x, SUN.y, SUN.z)), 0);
  const low = mix(color('#d9a68c'), color('#ffc27a'), pow(toSun, 3));
  let c = mix(low, color('#b58a93'), smoothstep(0.02, 0.2, up));
  c = mix(c, color('#5f7299'), smoothstep(0.12, 0.42, up));
  c = mix(c, color('#3e5c8a'), smoothstep(0.35, 0.9, up));
  // Nuvens finas, iluminadas por baixo
  const flat = dir.xz.div(up.add(0.16));
  const cloud = smoothstep(0.05, 0.55, mx_fractal_noise_float(vec3(flat.x.mul(0.9), flat.y.mul(2.1), 3.7), 4))
    .mul(smoothstep(0.02, 0.16, up))
    .mul(0.55);
  c = mix(c, mix(color('#e8a98f'), color('#ffd7a1'), pow(toSun, 4)), cloud);
  c = c.add(color('#ff9a4a').mul(pow(toSun, 9)).mul(0.45)).add(color('#ffd9a0').mul(pow(toSun, 90)).mul(0.9));
  if (withSun)
    c = c.add(
      color('#fff1d0')
        .mul(smoothstep(0.99965, 0.9998, toSun))
        .mul(14),
    );
  return c;
}

export function createSky(): T.Mesh {
  const m = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false });
  m.colorNode = skyColor(true);
  const mesh = new T.Mesh(new T.SphereGeometry(1500, 48, 24), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** Luz ambiente e reflexos gerados do próprio céu, sem o disco do sol (a luz direta já o representa). */
export function createEnvironment(renderer: T.WebGPURenderer): T.Texture {
  const scene = new T.Scene();
  const m = new T.MeshBasicNodeMaterial({ side: T.BackSide });
  m.colorNode = skyColor(false);
  scene.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), m));
  const floor = new T.Mesh(
    new T.CircleGeometry(49, 32).rotateX(-Math.PI / 2).translate(0, -1.5, 0),
    new T.MeshBasicNodeMaterial({ color: '#4d4742' }),
  );
  scene.add(floor);
  const pmrem = new T.PMREMGenerator(renderer);
  return pmrem.fromScene(scene, 0.02).texture;
}
