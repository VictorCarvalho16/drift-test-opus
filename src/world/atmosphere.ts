import * as T from 'three/webgpu';
import {
  cameraPosition,
  color,
  dot,
  fog,
  max,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalize,
  positionWorld,
  pow,
  rangeFogFactor,
  saturate,
  smoothstep,
  vec3,
} from 'three/tsl';
import type { Weather } from '../contracts';
import type { Vec3 } from './stage';

/** Direção do sol: baixo, sobre o mar, à frente e à direita de quem larga. */
export const SUN = new T.Vector3(-0.72, 0.24, 0.66).normalize();
/** À noite a luz com sombra é o clarão das nuvens, quase a pino. */
const MOON = new T.Vector3(-0.38, 0.86, -0.34).normalize();

export interface Atmosphere {
  light: T.Vector3;
  lightColor: string;
  lightPower: number;
  sky: string;
  ground: string;
  skyPower: number;
  environment: number;
  exposure: number;
  /** Realce de cor antes da curva de tons. */
  saturation: number;
  /** Força do brilho que vaza das fontes intensas (só no Alto). */
  bloom: number;
}
export const ATMOSPHERE: Record<Weather, Atmosphere> = {
  seco: {
    light: SUN,
    lightColor: '#ffc080',
    lightPower: 6,
    // Com o sol a 13,8°, a rua comercial fica toda na sombra: quem a ilumina é o céu (VIS-01)
    sky: '#b3a7b2',
    ground: '#7d6a5a',
    skyPower: 1.4,
    environment: 0.72,
    exposure: 1.3,
    saturation: 1.18,
    bloom: 0.22,
  },
  molhado: {
    light: MOON,
    lightColor: '#93a6dc',
    lightPower: 0.75,
    sky: '#4a5a96',
    ground: '#1d1a24',
    skyPower: 0.55,
    environment: 0.6,
    exposure: 1.3,
    saturation: 1.18,
    bloom: 0.3,
  },
};

function duskColor(withSun: boolean): Vec3 {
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

function nightColor(): Vec3 {
  const dir = normalize(positionWorld);
  const up = max(dir.y, 0);
  // Clarão da cidade, mais forte do lado da terra
  const inland = saturate(dir.x.mul(0.5).add(0.55));
  const low = mix(color('#232a4d'), color('#4a3a52'), inland);
  let c = mix(low, color('#171d38'), smoothstep(0, 0.22, up));
  c = mix(c, color('#0b1020'), smoothstep(0.18, 0.75, up));
  // Nuvens de chuva se abrindo
  const flat = dir.xz.div(up.add(0.22));
  const cloud = smoothstep(-0.15, 0.5, mx_fractal_noise_float(vec3(flat.x.mul(0.8), flat.y.mul(1.2), 1.3), 4))
    .mul(smoothstep(0.01, 0.2, up))
    .mul(0.75);
  c = mix(c, mix(color('#1d2444'), color('#3b3049'), inland.mul(smoothstep(0.6, 0.05, up))), cloud);
  const star = smoothstep(0.8, 0.95, mx_noise_float(dir.mul(190)))
    .mul(smoothstep(0.15, 0.5, up))
    .mul(cloud.oneMinus());
  return c.add(star.mul(0.35));
}

export function createSky(weather: Weather): T.Mesh {
  const m = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false });
  m.colorNode = weather === 'seco' ? duskColor(true) : nightColor();
  const mesh = new T.Mesh(new T.SphereGeometry(1500, 48, 24), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

export function createFog(weather: Weather): T.Node<'vec4'> {
  if (weather === 'molhado') return fog(color('#1a1f3a'), rangeFogFactor(45, 900).mul(0.92));
  const toSun = saturate(dot(normalize(positionWorld.sub(cameraPosition)), vec3(SUN.x, SUN.y, SUN.z)));
  return fog(mix(color('#c39a8b'), color('#f0b077'), pow(toSun, 2)), rangeFogFactor(140, 1500));
}

/**
 * Luz ambiente e reflexos gerados do próprio céu, sem o disco do sol (a luz direta já o representa).
 * À noite entram faixas de poste e neon, para a pintura do carro ter o que refletir.
 */
export function createEnvironment(renderer: T.WebGPURenderer, weather: Weather): T.RenderTarget {
  const scene = new T.Scene();
  const add = (geo: T.BufferGeometry, tone: string, power = 1, side: T.Side = T.FrontSide): void => {
    const m = new T.MeshBasicNodeMaterial({ side });
    m.colorNode = color(tone).mul(power);
    scene.add(new T.Mesh(geo, m));
  };
  const dome = new T.MeshBasicNodeMaterial({ side: T.BackSide });
  dome.colorNode = weather === 'seco' ? duskColor(false) : nightColor().mul(1.6);
  scene.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), dome));
  const flat = new T.CircleGeometry(49, 32).rotateX(-Math.PI / 2).translate(0, -1.5, 0);
  add(flat, weather === 'seco' ? '#4d4742' : '#15161f');
  if (weather === 'molhado') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      add(
        new T.BoxGeometry(5, 0.8, 1.6).rotateY(a).translate(Math.sin(a) * 19, 11, Math.cos(a) * 19),
        '#ffb46b',
        16,
      );
    }
    add(new T.BoxGeometry(1, 3.5, 9).translate(34, 6, 6), '#19e3d2', 5);
    add(new T.BoxGeometry(9, 2.5, 1).translate(10, 7, -34), '#ff3d8b', 5);
    add(new T.BoxGeometry(1, 2, 12).translate(-36, 3, -10), '#ffcf9a', 2);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    (mesh.material as T.Material).dispose();
  });
  return target;
}
