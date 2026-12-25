import type { CarSnapshot, CircleDef, TrackDef } from '../contracts';
import { FRAME, wrap } from './drift';
import { linkedCorners, RouteLine } from './route';

/** Pista de embalo antes da primeira curva e saída depois da última (m). */
const LEAD = 20;
const EXIT = 10;
/** Uma passada mais longa que isto não vale (s). */
export const SECTION_LIMIT = 60;

export type SectionEvent = 'fora' | 'entrou' | 'dentro' | 'completou' | 'cancelou';

/**
 * Trecho medido: sempre começa e termina no mesmo lugar, para comparar passadas pelo ponto da pista.
 * No pátio é uma volta no círculo; no circuito, as curvas ligadas.
 */
export interface Section {
  readonly name: string;
  /** Como fazer uma passada, para a interface mostrar. */
  readonly how: string;
  /** Posição no trecho, de 0 a 1. Pode recuar se o carro recuar. */
  readonly position: number;
  /** Sentido: +1 círculo à esquerda (ou circuito), -1 círculo à direita. */
  readonly side: number;
  /** Força o começo aqui: usado ao reler uma passada gravada. */
  begin(car: CarSnapshot, side: number): void;
  step(car: CarSnapshot): SectionEvent;
}

export function sectionFor(track: TrackDef): Section | null {
  const stretch = linkedCorners(track);
  if (stretch) return new RouteSection(new RouteLine(track.route!), stretch.from - LEAD, stretch.to + EXIT);
  return track.circles[0] ? new CircleSection(track.circles[0]) : null;
}

/** Uma volta em torno do centro. A linha de largada é o raio que aponta para +Z. */
class CircleSection implements Section {
  readonly name = 'Uma volta no círculo';
  readonly how =
    'Entre no círculo já de lado. A medida começa e termina na linha do outro lado do círculo; continue girando para emendar passadas.';
  position = 0;
  side = 1;
  private inside = false;
  private bearing: number | null = null;
  private swept = 0;
  private time = 0;

  constructor(private readonly c: CircleDef) {}

  begin(car: CarSnapshot, side: number): void {
    this.bearing = this.angleOf(car);
    this.open(side);
  }
  private open(side: number): void {
    this.inside = true;
    this.side = side;
    this.swept = this.position = this.time = 0;
  }
  private angleOf(car: CarSnapshot): number {
    return Math.atan2(car.position.x - this.c.x, car.position.z - this.c.z);
  }

  step(car: CarSnapshot): SectionEvent {
    const now = this.angleOf(car);
    const before = this.bearing;
    this.bearing = now;
    if (before === null) return 'fora';
    const r = Math.hypot(car.position.x - this.c.x, car.position.z - this.c.z);
    const moved = wrap(now - before);
    if (this.inside) {
      this.swept += moved * this.side;
      this.time += FRAME;
      if (this.swept >= Math.PI * 2) {
        // Emenda na próxima: a linha de chegada é a de largada
        this.open(this.side);
        this.swept = 0;
        this.position = 1;
        return 'completou';
      }
      if (r > this.c.outer + 12 || r < 3 || this.swept < -0.35 || this.time > SECTION_LIMIT) {
        this.inside = false;
        return 'cancelou';
      }
      this.position = Math.max(0, this.swept / (Math.PI * 2));
      return 'dentro';
    }
    const near = r > this.c.inner - 5 && r < this.c.outer + 7 && car.speed > 5;
    if (near && Math.abs(moved) < 1 && before * now <= 0 && Math.abs(now) < 1) {
      this.open(moved >= 0 ? 1 : -1);
      return 'entrou';
    }
    return 'fora';
  }
}

class RouteSection implements Section {
  readonly name = 'Curvas ligadas';
  readonly how =
    'Passe pelas curvas ligadas do circuito. A medida começa antes da primeira e termina na saída da última.';
  readonly side = 1;
  position = 0;
  private readonly size: number;
  private inside = false;
  private located = false;
  private time = 0;
  private done = 0;

  constructor(
    private readonly route: RouteLine,
    private readonly from: number,
    to: number,
  ) {
    this.size = to - from;
  }
  begin(car: CarSnapshot): void {
    this.route.locate(car.position.x, car.position.z);
    this.located = true;
    this.open();
    this.done = this.route.delta(this.from, this.route.s);
  }
  private open(): void {
    this.inside = true;
    this.position = this.time = this.done = 0;
  }
  step(car: CarSnapshot): SectionEvent {
    const { route } = this;
    if (!this.located) {
      route.locate(car.position.x, car.position.z);
      this.located = true;
      return 'fora';
    }
    const before = route.s;
    route.follow(car.position.x, car.position.z);
    const moved = route.delta(before, route.s);
    if (!this.inside) {
      const a = route.delta(this.from, before);
      const crossed = a < 0 && a + moved >= 0 && moved < 5;
      if (!crossed) return 'fora';
      this.open();
      this.done = a + moved;
      return 'entrou';
    }
    this.done += moved;
    this.time += FRAME;
    if (Math.abs(moved) > 10 || this.done < -10 || this.time > SECTION_LIMIT) {
      this.inside = false;
      return 'cancelou';
    }
    if (this.done >= this.size) {
      this.inside = false;
      this.position = 1;
      return 'completou';
    }
    this.position = Math.max(0, this.done / this.size);
    return 'dentro';
  }
}
