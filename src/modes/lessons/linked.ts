import type { LessonDef, TelemetryFrame, TrackDef } from '../../contracts';
import { FRAME, type DriftMeter } from '../drift';
import {
  exitSpan,
  inZone,
  linkedCorners,
  RouteLine,
  SECTORS,
  zonesOf,
  type Stretch,
  type Zone,
} from '../route';
import { nf } from '../text';
import type { Lesson, LessonCheck } from './lesson';
import { RoutePilot, type Turn } from './route-pilot';

const DRIFTED = 0.75;
const ZONES = 0.6;
/** Endireitada: reto por mais de 1 s. Uma é aceita. */
const FLAT = 10;
const LONG = 1;
const ALLOWED = 1;
/** Embalo entre a largada da lição e a primeira curva (m). */
const RUN_UP = 70;

const defFor = (track: TrackDef, route: RouteLine, stretch: Stretch): LessonDef => ({
  number: 7,
  title: 'Curvas ligadas',
  goal: `Emendar ${stretch.corners.length} curvas do circuito em um drift só, preparando a próxima durante a atual.`,
  steps: [
    {
      keys: 'Entre na primeira curva já de lado: use o freio de mão ou o balanço.',
      touch: 'Entre na primeira curva já de lado: use o Freio de mão ou o balanço.',
    },
    {
      keys: 'Passe pela faixa marcada no lado de dentro de cada curva.',
      touch: 'Passe pela faixa marcada no lado de dentro de cada curva.',
    },
    {
      keys: 'Antes do fim da curva, segure a tecla contrária ({left} ou {right}) para já chegar de lado na próxima.',
      touch: 'Antes do fim da curva, segure a seta contrária (◀ ou ▶) para já chegar de lado na próxima.',
    },
    {
      keys: 'A primeira curva tem cinco marcas: 1 entrada, 2 por fora, 3 por dentro, 4 troca de lado, 5 saída.',
      touch:
        'A primeira curva tem cinco marcas: 1 entrada, 2 por fora, 3 por dentro, 4 troca de lado, 5 saída.',
    },
  ],
  criterion:
    'Em uma passada: 75% da distância das curvas em drift, 60% das faixas de dentro cumpridas, no máximo uma endireitada de mais de 1 s e nenhuma rodada.',
  trackId: track.id,
  weather: 'seco',
  spawn: route.pose(stretch.from - RUN_UP),
});

export class LinkedCheck implements LessonCheck {
  progress = 0;
  feedback = 'Embale e entre na primeira curva já de lado.';
  done = false;
  private readonly zones: Zone[];
  private readonly zoned: Float64Array;
  /** Metros em drift em cada curva. */
  private readonly drifted: Float64Array;
  private readonly total: number;
  private located = false;
  private inside = false;
  /** Posição mais avançada nesta passada (m a partir do começo do trecho). */
  private best = 0;
  private at = 0;
  private flat = 0;
  private flats = 0;
  private spins = 0;
  /** Quais das cinco referências da primeira curva esta passada cumpriu. */
  private readonly sectors = [false, false, false, false, false];

  constructor(
    private readonly track: TrackDef,
    private readonly route: RouteLine,
    private readonly stretch: Stretch,
  ) {
    const corners = track.corners ?? [];
    this.zones = zonesOf(corners).filter((z) => stretch.corners.includes(z.corner));
    this.zoned = new Float64Array(this.zones.length);
    this.drifted = new Float64Array(stretch.corners.length);
    this.total = stretch.corners.reduce((sum, i) => sum + corners[i].to - corners[i].from, 0);
  }

  step({ car }: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    const { route, stretch } = this;
    const before = route.s;
    if (this.located) route.follow(car.position.x, car.position.z);
    else {
      route.locate(car.position.x, car.position.z);
      this.located = true;
      return;
    }
    const moved = route.delta(before, route.s);
    if (!this.inside) {
      const from = route.delta(stretch.from, before);
      if (!(from < 0 && from + moved >= 0 && moved < 5)) return;
      this.inside = true;
      this.at = this.best = from + moved;
      this.flat = this.flats = this.spins = 0;
      this.zoned.fill(0);
      this.drifted.fill(0);
      this.sectors.fill(false);
    }
    this.at += moved;
    if (Math.abs(moved) > 10 || this.at < -10)
      return this.end('Você saiu do trecho. Volte para antes da primeira curva.');
    const fresh = Math.max(0, this.at - this.best);
    this.best += fresh;
    if (drift.spun) this.spins++;

    const { s } = route;
    if (drift.drifting) {
      for (let i = 0; i < this.drifted.length; i++) {
        const c = this.track.corners![stretch.corners[i]];
        if (s >= c.from && s <= c.to) this.drifted[i] += fresh;
      }
      for (let i = 0; i < this.zones.length; i++)
        if (inZone(this.zones[i], s, route.offset, route.width)) this.zoned[i] += fresh;
    }
    this.mark(s, drift);
    if (drift.abs < FLAT) {
      this.flat += FRAME;
      if (this.flat >= LONG && this.flat - FRAME < LONG) this.flats++;
    } else this.flat = 0;
    this.progress = Math.min(0.99, Math.max(0, this.best / (stretch.to - stretch.from)));
    if (this.at >= stretch.to - stretch.from) this.judge();
  }

  /** Confere as referências numeradas da primeira curva. */
  private mark(s: number, drift: DriftMeter): void {
    const i = this.stretch.corners[0];
    const c = this.track.corners![i];
    const side = c.side === 'esquerda' ? 1 : -1;
    const span = exitSpan(this.track.corners!, i);
    const length = c.to - c.from;
    const { route, sectors } = this;
    const from = s - c.from;
    if (drift.drifting && from >= 0 && from < 5) sectors[0] = true;
    if (drift.drifting && from >= 0 && from < length / 3 && route.offset * side < 0) sectors[1] = true;
    if (this.zones[0] && this.zoned[0] >= (this.zones[0].to - this.zones[0].from) / 2) sectors[2] = true;
    if (from > (length * 2) / 3 && s <= c.to + span && drift.angle * side < -FLAT) sectors[3] = true;
    if (
      drift.drifting &&
      s > c.to + span * 0.6 &&
      s <= c.to + span &&
      Math.abs(route.offset) <= route.width / 2
    )
      sectors[4] = true;
  }
  private report(): string {
    const name = this.track.corners![this.stretch.corners[0]].name;
    return `Marcas em ${name}: ${SECTORS.map((t, i) => `${i + 1} ${t} ${this.sectors[i] ? '✓' : '✗'}`).join(', ')}.`;
  }

  restart(): void {
    this.located = this.inside = false;
    if (!this.done) this.progress = 0;
  }

  private judge(): void {
    let sum = 0;
    let worst = 0;
    let low = Infinity;
    for (let i = 0; i < this.drifted.length; i++) {
      const c = this.track.corners![this.stretch.corners[i]];
      const part = this.drifted[i] / (c.to - c.from);
      sum += this.drifted[i];
      if (part < low) {
        low = part;
        worst = i;
      }
    }
    let hit = 0;
    this.zones.forEach((z, i) => {
      if (this.zoned[i] >= (z.to - z.from) / 2) hit++;
    });
    const drifted = sum / this.total;
    const corner = this.track.corners![this.stretch.corners[worst]].name;
    if (this.spins > 0)
      return this.end('O carro rodou no trecho. Entre com menos velocidade ou menos ângulo.');
    if (drifted < DRIFTED)
      return this.end(
        `${nf(drifted * 100)}% das curvas em drift; faltam 75%. O pior ponto foi ${corner}: troque de lado antes de chegar nela.`,
      );
    if (this.flats > ALLOWED)
      return this.end(
        `O carro ficou reto por mais de 1 s ${this.flats} vezes. Emende a próxima curva mais cedo.`,
      );
    if (hit / this.zones.length < ZONES)
      return this.end(
        `${hit} de ${this.zones.length} faixas de dentro. O drift está bom: agora feche mais a linha.`,
      );
    this.done = true;
    this.progress = 1;
    this.inside = false;
    this.feedback = `Trecho ligado: ${nf(drifted * 100)}% das curvas em drift e ${hit} de ${this.zones.length} faixas de dentro. ${this.report()}`;
  }
  private end(feedback: string): void {
    this.inside = false;
    this.progress = 0;
    // Saiu antes do fim da primeira curva: as marcas ainda não dizem nada
    const c = this.track.corners![this.stretch.corners[0]];
    this.feedback = this.best + this.stretch.from > c.to ? `${feedback} ${this.report()}` : feedback;
  }
}

/**
 * Como a demonstração faz as quatro curvas ligadas da Volta do Farol Velho: um balanço para a esquerda, freio de
 * mão para a primeira e troca de lado antes de cada uma das outras. Valores achados por busca na simulação, com a
 * aderência variando de −2% a +2%: a demonstração não pode depender de um valor exato do pneu.
 */
const FAROL_ID = 'volta-do-farol-velho';
const FAROL_TURNS: readonly Turn[] = [
  { side: 1, at: 89.02, hand: 0, angle: 39.2, gain: 4.9, speed: 10.72, drag: 7.21, inner: 2.91, look: 0.79 },
  {
    side: -1,
    at: 97.8,
    hand: 0.43,
    angle: 33.61,
    gain: 2.62,
    speed: 21.74,
    drag: 5.42,
    inner: 4.53,
    look: 0.83,
  },
  {
    side: 1,
    at: 137.44,
    hand: 0.14,
    angle: 37.94,
    gain: 3.27,
    speed: 16.68,
    drag: 3.51,
    inner: 6.12,
    look: 1.22,
  },
  {
    side: -1,
    at: 236.77,
    hand: 0.29,
    angle: 41.67,
    gain: 2.55,
    speed: 17.83,
    drag: 6.24,
    inner: 3.28,
    look: 0.75,
  },
  {
    side: 1,
    at: 298.26,
    hand: 0.29,
    angle: 39.65,
    gain: 0,
    speed: 14.22,
    drag: 7.71,
    inner: -0.76,
    look: 1.53,
  },
];

/** Precisa de uma pista com eixo e curvas. */
export function linkedLesson(track: TrackDef): Lesson {
  const stretch = linkedCorners(track);
  if (!stretch) throw new Error(`A lição 7 precisa de um circuito; ${track.id} não tem eixo.`);
  const route = new RouteLine(track.route!);
  const check = new LinkedCheck(track, route, stretch);
  const demo =
    track.id === FAROL_ID ? new RoutePilot(track, FAROL_TURNS, stretch.to + 10, () => check.done) : null;
  return { def: defFor(track, route, stretch), check, demo };
}
