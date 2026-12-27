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

/** Pixels desenhados por pixel da tela. Acima de 1 em cada lado, a sobra vira contorno sem serrilhado. */
export type Sharpness = 'auto' | 'nativa' | 'alta' | 'maxima';
const SHARPNESS: Record<Exclude<Sharpness, 'auto'>, number> = { nativa: 1, alta: 1.5, maxima: 2 };
/** Além da tela, o desenho cresce até aqui: 4K. */
const MOST_PIXELS = 3840 * 2160;
/** Quantos pixels desenhar por ponto da página. `density` é o `devicePixelRatio`; `w` e `h` são pontos da página. */
export function pixelRatio(
  choice: Sharpness,
  quality: Quality,
  w: number,
  h: number,
  density: number,
): number {
  if (choice === 'auto') {
    // Tela de celular tem poucos pontos lógicos: dá para desenhar mais nítido com menos pixels que 1080p
    const small = w * h < 500_000 && quality !== 'baixo' ? 1.75 : 1;
    return Math.min(density, Math.max(small, QUALITY[quality].maxPixelRatio));
  }
  return Math.min(
    density * SHARPNESS[choice],
    Math.max(density, Math.sqrt(MOST_PIXELS / Math.max(1, w * h))),
  );
}
