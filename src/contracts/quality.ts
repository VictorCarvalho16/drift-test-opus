export type Quality = 'alto' | 'medio' | 'baixo';
export type Backend = 'webgpu' | 'webgl';
/** Nível de um efeito caro, separado da qualidade geral. */
export type Detail = 'alta' | 'media' | 'baixa' | 'desligada';
/** `auto` segue a qualidade geral. */
export type DetailChoice = 'auto' | Detail;
export interface QualitySpec {
  maxPixelRatio: number;
  msaa: boolean;
  shadow: Detail;
  bloom: boolean;
  /** Fração da vegetação e dos prédios. */
  density: number;
  smoke: Detail;
}
/** Ordem de corte: pós-processamento, reflexos, densidade do cenário, fumaça. A física nunca muda. */
export const QUALITY: Record<Quality, QualitySpec> = {
  alto: { maxPixelRatio: 1.5, msaa: true, shadow: 'alta', bloom: true, density: 1, smoke: 'alta' },
  medio: { maxPixelRatio: 1, msaa: true, shadow: 'media', bloom: false, density: 0.6, smoke: 'media' },
  baixo: { maxPixelRatio: 1, msaa: false, shadow: 'baixa', bloom: false, density: 0.35, smoke: 'baixa' },
};

/** Nível que vale para a escolha. No celular, a fumaça automática é a baixa: é o efeito que mais pesa nele. */
export const smokeLevel = (choice: DetailChoice, quality: Quality, touch: boolean): Detail =>
  choice === 'auto' ? (touch ? 'baixa' : QUALITY[quality].smoke) : choice;
export const shadowLevel = (choice: DetailChoice, quality: Quality): Detail =>
  choice === 'auto' ? QUALITY[quality].shadow : choice;
