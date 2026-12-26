/** Modelo 3D trocável do carro. A física não depende dele. */
export interface CarAsset {
  url: string;
  /** Rodas na ordem DE, DD, TE, TD. */
  wheelNodes: [string, string, string, string];
  /** Peças do nó da roda que não giram (pinça). */
  staticWheelParts: RegExp;
  /** Medidas do modelo em metros, para ajustar às da física. */
  wheelbase: number;
  track: number;
  wheelRadius: number;
  /** Expressão que reconhece o material da pintura e a cor. */
  paint: { match: RegExp; color: string }[];
  credit: string;
}
/** Medidas físicas necessárias para posicionar o modelo. */
export interface CarDims {
  wheelbase: number;
  track: number;
  wheelRadius: number;
  cgHeight: number;
}
