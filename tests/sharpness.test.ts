import { describe, expect, it } from 'vitest';
import { decode } from '../src/app/storage';
import { pixelRatio, type Sharpness } from '../src/contracts';

const width = (k: Sharpness, w: number, h: number, density = 1): number =>
  Math.round(w * pixelRatio(k, 'alto', w, h, density));

describe('nitidez', () => {
  it('em 1080p, vai da tela até 4K', () => {
    expect(['auto', 'nativa', 'alta', 'maxima'].map((k) => width(k as Sharpness, 1920, 1080))).toEqual([
      1920, 1920, 2880, 3840,
    ]);
  });
  it('não passa de 4K, mas nunca fica abaixo da tela', () => {
    // 4K com a escala do Windows em 200%: a automática desenha menos que a tela; as outras, a tela inteira
    expect(width('auto', 1920, 1080, 2)).toBe(2880);
    expect(width('nativa', 1920, 1080, 2)).toBe(3840);
    expect(width('maxima', 1920, 1080, 2)).toBe(3840);
    expect(width('maxima', 2560, 1440)).toBe(3840);
    expect(width('maxima', 5120, 2880)).toBe(5120);
  });
  it('a automática repete o que o jogo já fazia', () => {
    expect(pixelRatio('auto', 'alto', 1920, 1080, 3)).toBe(1.5);
    expect(pixelRatio('auto', 'medio', 1920, 1080, 3)).toBe(1);
    expect(pixelRatio('auto', 'medio', 390, 844, 3)).toBe(1.75);
    expect(pixelRatio('auto', 'baixo', 390, 844, 3)).toBe(1);
  });
  it('opções salvas antes dela continuam valendo', () => {
    const options = { quality: 'baixo', backend: 'webgl', volume: 0.3, calm: false, hudScale: 100 };
    const old = decode(JSON.stringify({ options })).options;
    expect([old.quality, old.volume, old.sharpness]).toEqual(['baixo', 0.3, 'auto']);
    const saved = decode(JSON.stringify({ options: { ...options, sharpness: 'maxima' } })).options;
    expect(saved.sharpness).toBe('maxima');
  });
});
