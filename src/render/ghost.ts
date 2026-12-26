import * as T from 'three/webgpu';
import { cameraPosition, color, float, mix, normalize, normalWorld, positionWorld, pow } from 'three/tsl';
import type { CarSnapshot } from '../contracts';

/** Segundo carro translúcido, para comparar duas passadas. Só a silhueta: dois desenhos, sem sombra. */
export class Ghost {
  readonly root = new T.Group();
  private readonly frame = new T.Group();

  constructor(outline: T.BufferGeometry) {
    // Primeiro só a profundidade, para as peças de trás não se somarem na transparência
    const depth = new T.MeshBasicNodeMaterial({ colorWrite: false, side: T.DoubleSide });
    const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide });
    const facing = normalize(cameraPosition.sub(positionWorld)).dot(normalWorld).abs();
    const rim = pow(float(1).sub(facing), 2);
    m.colorNode = mix(color('#1fa3a3'), color('#c9fff8'), rim);
    m.opacityNode = rim.mul(0.55).add(0.28);
    const first = new T.Mesh(outline, depth);
    const second = new T.Mesh(outline, m);
    first.renderOrder = 6;
    second.renderOrder = 7;
    // Transparentes vêm depois dos opacos: assim o fantasma não apaga o que está atrás dele
    depth.transparent = true;
    // Sem isto o three desenha cada malha duas vezes, uma por face
    depth.forceSinglePass = m.forceSinglePass = true;
    this.frame.add(first, second);
    this.root.add(this.frame);
    this.hide();
  }

  show(s: CarSnapshot, shift = 0): void {
    this.frame.position.z = shift;
    this.root.visible = true;
    this.root.position.set(s.position.x, s.position.y, s.position.z);
    this.root.quaternion.set(s.rotation.x, s.rotation.y, s.rotation.z, s.rotation.w);
  }
  hide(): void {
    this.root.visible = false;
  }
  dispose(): void {
    for (const c of this.frame.children) ((c as T.Mesh).material as T.Material).dispose();
  }
}
