import type { Family } from './farol';

/** Os quatro trechos da volta: cada um tem paleta, luz e um marco próprio (PJ-14 e PJ-15). */
export type Sector = 'orla' | 'mercado' | 'sobrados' | 'porto';

/** Trecho a `s` metros da largada. As divisas caem no meio de retas, longe das curvas. */
export const sectorAt = (s: number): Sector =>
  s < 240 || s >= 742 ? 'orla' : s < 405 ? 'mercado' : s < 500 ? 'sobrados' : 'porto';

export interface SectorStyle {
  tones: Record<Family, string[]>;
  trims: string[];
  /** Cor dos postes à noite. */
  lamp: string;
  /** Parte das janelas com luz fria, de 0 a 1. */
  cool: number;
  /** Listras dos toldos; sem elas, a loja tem marquise. */
  awning?: [string, string][];
}

export const SECTORS: Record<Sector, SectorStyle> = {
  // Pastéis e branco de cidade de praia
  orla: {
    tones: {
      sobrado: ['#8fbdb8', '#e0b7a4', '#e6d3a3', '#a9c3cf', '#d9a3a0'],
      comercio: ['#d6d0c2', '#b9cbc8', '#e0cfae'],
      apartamentos: ['#e4ddcf', '#cfd6d4', '#e2c9b4'],
    },
    trims: ['#f6f0e2', '#f6f0e2', '#2f7f83'],
    lamp: '#ffb46b',
    cool: 0.22,
  },
  // Ocre e barro, com toldos listrados
  mercado: {
    tones: {
      sobrado: ['#c8813a', '#b9553a', '#d29a3f', '#a8683f'],
      comercio: ['#c08a4a', '#a9603f', '#b99a5a'],
      apartamentos: ['#c79a6c', '#b98260'],
    },
    trims: ['#f0dfbd', '#1f6f6b', '#5a2f22'],
    lamp: '#ff9d45',
    cool: 0.03,
    awning: [
      ['#c23b2a', '#f3e8d2'],
      ['#1f7f78', '#f3e8d2'],
      ['#d9962b', '#f3e8d2'],
    ],
  },
  // Centro antigo caiado, com janelas azuis
  sobrados: {
    tones: {
      sobrado: ['#ece6d8', '#e6dcc6', '#dfe3e2', '#efe0b4'],
      comercio: ['#ddd5c4', '#cfd3d2'],
      apartamentos: ['#e2dccd', '#d3d2cb'],
    },
    trims: ['#2b4f8f', '#2b4f8f', '#a3482f'],
    lamp: '#ffc489',
    cool: 0.08,
  },
  // Tijolo, zinco e luz branca de trabalho
  porto: {
    tones: {
      sobrado: ['#8d4f3c', '#7a5a4c', '#6f6a64'],
      comercio: ['#6e7f86', '#7b4a3a', '#8a8f8e', '#566a72'],
      apartamentos: ['#8f8a82', '#7d868a'],
    },
    trims: ['#3a4146', '#c9862f', '#d5d2c8'],
    lamp: '#cfe0ff',
    cool: 0.78,
  },
};
