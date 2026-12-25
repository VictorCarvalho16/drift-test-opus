export type Quality = 'alto' | 'medio' | 'baixo';
export type Backend = 'webgpu' | 'webgl';
export interface QualitySpec {
  maxPixelRatio: number;
  msaa: boolean;
  shadowMap: number;
  bloom: boolean;
  /** Fração da vegetação e dos prédios. */
  density: number;
  smoke: number;
}
/** Ordem de corte: pós-processamento, reflexos, densidade do cenário, fumaça. A física nunca muda. */
export const QUALITY: Record<Quality, QualitySpec> = {
  alto: { maxPixelRatio: 1.5, msaa: true, shadowMap: 4096, bloom: true, density: 1, smoke: 700 },
  medio: { maxPixelRatio: 1, msaa: true, shadowMap: 2048, bloom: false, density: 0.6, smoke: 450 },
  baixo: { maxPixelRatio: 1, msaa: false, shadowMap: 1024, bloom: false, density: 0.35, smoke: 220 },
};
