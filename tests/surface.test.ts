import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { surfaceFiles, SURFACE_CREDITS } from '../src/render/surfaces';

const read = (file: string): Buffer => readFileSync(`public/assets/textures/${file}.ktx2`);

describe('texturas de superfície', () => {
  it.each(['alto', 'medio', 'baixo'] as const)('existem, no tamanho do nome e com mipmaps: %s', (quality) => {
    for (const file of Object.values(surfaceFiles(quality))) {
      const data = read(file);
      expect(data.subarray(1, 7).toString('latin1')).toBe('KTX 20');
      const size = Number(file.split('-')[1]);
      expect([data.readUInt32LE(20), data.readUInt32LE(24)]).toEqual([size, size]);
      // Sem todos os níveis, o asfalto cintila à distância
      expect(data.readUInt32LE(40)).toBe(Math.log2(size) + 1);
    }
  });
  it('cabem no orçamento de download: 8 MB no Alto e 4 MB no celular', () => {
    const total = (q: 'alto' | 'baixo'): number =>
      Object.values(surfaceFiles(q)).reduce((sum, f) => sum + read(f).length, 0) / 2 ** 20;
    expect(total('alto')).toBeLessThan(8);
    expect(total('baixo')).toBeLessThan(4);
  });
  it('todos os autores aparecem no crédito do jogo e no registro de licenças', () => {
    const record = readFileSync('ASSETS_LICENSES.md', 'utf8');
    for (const author of ['Dimitrios Savva', 'Amal Kumar', 'Dario Barresi', 'Charlotte Baglioni']) {
      expect(SURFACE_CREDITS).toContain(author);
      expect(record).toContain(author);
    }
  });
});
