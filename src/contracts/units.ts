/** Conversões entre SI (interno) e unidades da interface. Eixos e sinais: docs/PHYSICS_SPEC.md, seção 1. */
export const DEG = Math.PI / 180;
export const GRAVITY = 9.81;
export const CV_TO_W = 735.49875;
export const radToDeg = (r: number): number => r / DEG;
export const degToRad = (d: number): number => d * DEG;
export const msToKmh = (v: number): number => v * 3.6;
export const radsToRpm = (w: number): number => (w * 30) / Math.PI;
export const rpmToRads = (n: number): number => (n * Math.PI) / 30;
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
