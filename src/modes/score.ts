import {
  clamp,
  radToDeg,
  type CarSnapshot,
  type GameMode,
  type ModeView,
  type ScoreView,
  type TelemetryFrame,
  type TrackDef,
} from '../contracts';
import { FRAME, SPIN_ANGLE, wrap } from './drift';
import { inZone, RouteLine, zonesOf, type Zone } from './route';

/** Regras de docs/discovery/ux.md, seções 7.2 a 7.4. */
export const SCORE = {
  perMeter: 10,
  /** Velocidade de referência (m/s) e fator máximo. */
  speed: 15,
  speedMax: 1.2,
  start: { angle: 12, speed: 7 },
  end: { angle: 6, speed: 5 },
  /** Fatores de linha: fora da faixa, na faixa e na zona de precisão. */
  line: { off: 0.6, on: 1, zone: 1.3 },
  /** A faixa é a parte central da pista: distância máxima do eixo em fração da largura. */
  band: 0.35,
  combo: { step: 0.25, max: 3, metres: 40, wait: 1.5, touch: 0.5 },
  swap: { angle: 20, seconds: 0.7, metres: 15 },
  /** Fluidez: bônus máximo, desconto por correção brusca e variação que conta como brusca (graus/s). */
  flow: { bonus: 0.2, cost: 0.04, rate: 30 },
  /** Batida mais fraca que isto é só um toque (m/s). */
  hard: 1,
  /** Carroceria raspando acima desta velocidade: o metro não paga (m/s). */
  scrape: 1,
  /** Girar para o mesmo lado no treino livre: valor de cada volta e distância sem drift que zera a conta (m). */
  donut: { worth: [1, 0.5, 0.25, 0], leave: 40 },
  cut: 10,
  grade: { line: 35, angle: 25, flow: 20, speed: 20 },
} as const;

/** A: 0 até 10°, 1 de 35° a 50°, 0,5 em 65° e 0 em 80°. */
export function angleFactor(deg: number): number {
  const a = Math.abs(deg);
  if (a <= 50) return clamp((a - 10) / 25, 0, 1);
  return a <= 65 ? 1 - ((a - 50) / 15) * 0.5 : clamp(0.5 - ((a - 65) / 15) * 0.5, 0, 0.5);
}
export const speedFactor = (speed: number): number => clamp(speed / SCORE.speed, 0, SCORE.speedMax);

/** Pontos = 10 × A × V × L × C × G × metros. */
export const points = (
  deg: number,
  speed: number,
  line: number,
  combo: number,
  donut: number,
  metres: number,
): number => SCORE.perMeter * angleFactor(deg) * speedFactor(speed) * line * combo * donut * metres;

/** Bônus de fluidez de uma deriva (0 a 0,2), pelas correções bruscas. */
export const flowBonus = (jerks: number): number => Math.max(0, SCORE.flow.bonus - SCORE.flow.cost * jerks);

/** Nota didática de 0 a 100: diz onde melhorar. `flow` vai de 0 a 1. */
export const grade = (line: number, angle: number, flow: number, speed: number): number => {
  const g = SCORE.grade;
  return g.line * Math.min(1, line) + g.angle * angle + g.flow * flow + g.speed * Math.min(1, speed);
};

const NOTE = {
  slow: 'Devagar demais para pontuar: passe de 25 km/h.',
  back: 'Voltar pela pista não pontua.',
  again: 'Este trecho já pontuou. Siga em frente.',
  same: 'Girar para o mesmo lado rende cada vez menos. Troque de lado ou ande 40 m sem derrapar.',
  spin: 'Rodou: o bônus do combo se perdeu.',
  hit: 'Bateu: o bônus do combo se perdeu.',
  touch: 'Encostou: o combo caiu.',
  out: 'Saiu da pista: o bônus do combo se perdeu.',
  scrape: 'Raspando no muro: não pontua.',
  cut: 'Cortou caminho: esta volta não vale recorde.',
};
/** Tempo que um aviso de acontecimento fica no ar (s). */
const NOTE_TIME = 2.5;

/**
 * Pontua um drift só com dados da física. Com `route`, cada metro novo do eixo paga uma vez;
 * sem ele (pátio), vale a distância andada, com desconto a cada volta para o mesmo lado, de qualquer tamanho.
 */
export class ScoreKeeper {
  readonly view: ScoreView = { total: 0, combo: 0, multiplier: 1, best: 0, note: '' };
  /** Pontos da última volta completa. */
  lastLap = 0;
  private readonly route: RouteLine | null;
  private readonly zones: Zone[];
  /** Metros cumpridos dentro de cada zona nesta passagem; -1 = já premiada. */
  private readonly zoned: Float64Array;

  private hits = 0;
  // Progresso no eixo
  private travel = 0;
  private paid = 0;
  private valid = true;
  private behind = false;
  // Drift atual
  private drifting = false;
  private rest = 0;
  private last = 0;
  private jerk = 0;
  private jerks = 0;
  private earned = 0;
  private earnedMetres = 0;
  private run = 0;
  /** Soma do combo sem multiplicador: fica garantida mesmo se o combo se perder. */
  private base = 0;
  // Trocas de lado
  private side = 0;
  private sideTime = 0;
  private sideRun = 0;
  private proven = 0;
  // Giro da trajetória em drift, com sinal (rad), e metros andados desde o fim do último drift
  private turn = 0;
  private course = 0;
  private walked = 0;
  private noteLeft = 0;
  private spinning = false;
  // Médias da nota
  private metres = 0;
  private sumLine = 0;
  private sumAngle = 0;
  private sumSpeed = 0;
  private sumFlow = 0;

  constructor(track: TrackDef, best = 0) {
    this.route = track.route && track.route.length > 2 ? new RouteLine(track.route) : null;
    this.zones = this.route ? zonesOf(track.corners ?? []) : [];
    this.zoned = new Float64Array(this.zones.length);
    this.view.best = best;
  }

  /** Nota de 0 a 100 da volta ou sessão atual; 0 sem drift. */
  get grade(): number {
    const m = this.metres;
    if (m < 1) return 0;
    const flow = this.sumFlow + this.earnedMetres * (flowBonus(this.jerks) / SCORE.flow.bonus);
    return grade(this.sumLine / m, this.sumAngle / m, flow / m, this.sumSpeed / m);
  }

  reset(car: CarSnapshot): void {
    this.hits = car.body.hits;
    this.route?.locate(car.position.x, car.position.z);
    this.last = radToDeg(car.driftAngle);
    this.course = Math.atan2(car.velocity.x, car.velocity.z);
    this.turn = this.walked = this.noteLeft = 0;
    this.spinning = false;
    this.view.total = 0;
    this.view.note = '';
    this.startLap();
    this.dropCombo();
  }

  step({ car }: TelemetryFrame): void {
    const { view } = this;
    const deg = radToDeg(car.driftAngle);
    const abs = Math.abs(deg);
    const rate = (deg - this.last) / FRAME;
    this.last = deg;
    this.noteLeft = Math.max(0, this.noteLeft - FRAME);
    if (this.noteLeft === 0) view.note = '';

    const walked = car.forwardSpeed > 0 ? car.speed * FRAME : 0;
    let ds = this.route ? this.advance(car) : walked;
    const worth = this.route ? 1 : this.donut(car);

    if (car.body.hits !== this.hits) {
      this.hits = car.body.hits;
      if (!car.body.hitCone) {
        if (car.body.hitSpeed >= SCORE.hard) this.lose(NOTE.hit);
        else {
          view.multiplier = Math.max(1, view.multiplier - SCORE.combo.touch);
          this.say(NOTE.touch);
        }
      }
    }
    if (abs > SPIN_ANGLE && car.speed > 2) {
      if (!this.spinning) this.lose(NOTE.spin);
      this.spinning = true;
    } else if (abs < 45) this.spinning = false;
    if (this.wheelsOn(car) < 2) {
      if (this.drifting || view.combo > 0) this.lose(NOTE.out);
      ds = 0;
    }
    const scraping = car.body.scrape > SCORE.scrape;
    if (scraping) ds = 0;

    if (!this.drifting && !this.spinning && abs > SCORE.start.angle && car.speed > SCORE.start.speed)
      this.beginDrift();
    else if (this.drifting && (abs < SCORE.end.angle || car.speed < SCORE.end.speed)) this.endDrift();

    if (this.drifting) {
      this.score(car, deg, rate, ds, worth);
      if (this.noteLeft === 0)
        view.note = scraping
          ? NOTE.scrape
          : worth < 1
            ? NOTE.same
            : this.route && ds === 0
              ? this.behind
                ? NOTE.back
                : NOTE.again
              : '';
    } else {
      this.rest += FRAME;
      if (view.combo > 0 && this.rest > SCORE.combo.wait) this.bank();
      if (this.noteLeft === 0 && abs > SCORE.start.angle && car.speed > 2 && !this.spinning)
        view.note = NOTE.slow;
    }
    if (this.route && this.travel >= this.route.length) this.finishLap();
  }

  /** Garante o combo em aberto. Usado no fim de uma passada medida. */
  settle(): void {
    if (this.drifting) this.endDrift();
    this.bank();
  }

  /** Metros inéditos no eixo da pista neste quadro. */
  private advance(car: CarSnapshot): number {
    const route = this.route!;
    const before = route.s;
    route.follow(car.position.x, car.position.z);
    const moved = route.delta(before, route.s);
    this.travel += moved;
    this.behind = moved < 0;
    if (Math.abs(moved) > SCORE.cut) {
      if (moved > 0) this.valid = false;
      this.lose(moved > 0 ? NOTE.cut : NOTE.back);
      this.paid = Math.max(this.paid, this.travel);
      return 0;
    }
    const fresh = Math.max(0, this.travel - this.paid);
    this.paid += fresh;
    return fresh;
  }

  /** Quanto vale girar para este lado: cai a cada volta completa, qualquer que seja o tamanho do círculo. */
  private donut(car: CarSnapshot): number {
    if (car.speed > 1) {
      const course = Math.atan2(car.velocity.x, car.velocity.z);
      if (this.drifting) this.turn += wrap(course - this.course);
      this.course = course;
    }
    if (!this.drifting && !this.spinning) {
      this.walked += car.speed * FRAME;
      if (this.walked >= SCORE.donut.leave) this.turn = 0;
    }
    return SCORE.donut.worth[Math.min(3, Math.floor(Math.abs(this.turn) / (Math.PI * 2)))];
  }

  /** Rodas com apoio e dentro da largura da pista. */
  private wheelsOn(car: CarSnapshot): number {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const w = car.wheels[i];
      if (!w.contact) continue;
      if (!this.route || Math.abs(this.route.offsetOf(w.point.x, w.point.z)) <= this.route.width / 2) n++;
    }
    return n;
  }

  private score(car: CarSnapshot, deg: number, rate: number, ds: number, worth: number): void {
    const { view, route } = this;
    let line: number = SCORE.line.on;
    if (route) {
      if (Math.abs(route.offset) > route.width * SCORE.band) line = SCORE.line.off;
      for (let i = 0; i < this.zones.length; i++) {
        const zone = this.zones[i];
        if (!inZone(zone, route.s, route.offset, route.width)) continue;
        line = SCORE.line.zone;
        if (this.zoned[i] < 0) continue;
        this.zoned[i] += ds;
        if (this.zoned[i] >= (zone.to - zone.from) / 2) {
          this.zoned[i] = -1;
          this.raise();
        }
      }
    }
    const plain = points(deg, car.speed, line, 1, worth, ds);
    this.base += plain;
    this.earned += plain * view.multiplier;
    view.combo += plain * view.multiplier;

    if (Math.abs(rate) > SCORE.flow.rate) {
      const now = Math.sign(rate);
      if (this.jerk !== 0 && now !== this.jerk) this.jerks++;
      this.jerk = now;
    }
    this.metres += ds;
    this.earnedMetres += ds;
    this.sumLine += Math.min(1, line) * ds;
    this.sumAngle += angleFactor(deg) * ds;
    this.sumSpeed += Math.min(1, car.speed / SCORE.speed) * ds;

    // Só metro que paga conta para o combo
    const useful = worth > 0 ? ds : 0;
    this.run += useful;
    if (this.run >= SCORE.combo.metres) {
      this.run -= SCORE.combo.metres;
      this.raise();
    }
    const side = Math.sign(deg);
    if (Math.abs(deg) < SCORE.swap.angle || side !== this.side) this.sideTime = this.sideRun = 0;
    this.side = side;
    if (Math.abs(deg) >= SCORE.swap.angle) {
      this.sideTime += FRAME;
      // Conta também metro que não paga: é trocando de lado que ele volta a pagar
      this.sideRun += ds;
      // Troca de lado comprovada: o giro acumulado para o lado antigo deixa de descontar
      if (this.sideTime >= SCORE.swap.seconds && this.sideRun >= SCORE.swap.metres && this.turn * side < 0)
        this.turn = 0;
      if (this.sideTime >= SCORE.swap.seconds && this.sideRun >= SCORE.swap.metres && this.proven !== side) {
        if (this.proven !== 0) this.raise();
        this.proven = side;
      }
    }
  }

  private raise(): void {
    this.view.multiplier = Math.min(SCORE.combo.max, this.view.multiplier + SCORE.combo.step);
  }
  private beginDrift(): void {
    this.drifting = true;
    this.rest = this.jerk = this.jerks = this.earned = this.run = this.earnedMetres = this.walked = 0;
  }
  private endDrift(): void {
    const bonus = flowBonus(this.jerks);
    this.view.combo += this.earned * bonus;
    this.sumFlow += this.earnedMetres * (bonus / SCORE.flow.bonus);
    this.earnedMetres = 0;
    this.drifting = false;
    this.rest = 0;
  }
  private bank(): void {
    this.view.total += this.view.combo;
    this.dropCombo();
    if (!this.route) this.view.best = Math.max(this.view.best, this.view.total);
  }
  /** Perde só o bônus: a soma sem multiplicador fica. */
  private lose(why: string): void {
    this.view.total += this.base;
    this.dropCombo();
    this.say(why);
  }
  private dropCombo(): void {
    this.view.combo = this.base = this.earned = this.run = this.earnedMetres = 0;
    this.view.multiplier = 1;
    this.drifting = false;
    this.rest = this.jerk = this.jerks = this.proven = this.side = this.sideTime = this.sideRun = 0;
  }
  private startLap(): void {
    this.travel = this.paid = 0;
    this.valid = true;
    this.zoned.fill(0);
    this.metres = this.sumLine = this.sumAngle = this.sumSpeed = this.sumFlow = 0;
  }
  private finishLap(): void {
    if (this.drifting) this.endDrift();
    this.view.total += this.view.combo;
    this.dropCombo();
    const total = Math.round(this.view.total);
    if (this.valid) this.view.best = Math.max(this.view.best, this.view.total);
    this.say(
      this.valid ? `Volta completa: ${total} pontos.` : `Volta com corte: ${total} pontos, sem recorde.`,
    );
    this.lastLap = this.view.total;
    this.view.total = 0;
    this.startLap();
  }
  private say(note: string): void {
    this.view.note = note;
    this.noteLeft = NOTE_TIME;
  }
}

/** Modo Desafio: uma volta por tentativa. No pátio, que não tem eixo, vale a regra do treino livre. */
export class ChallengeMode implements GameMode {
  readonly keeper: ScoreKeeper;
  readonly view: ModeView;
  constructor(track: TrackDef, best = 0) {
    this.keeper = new ScoreKeeper(track, best);
    this.view = { mode: 'desafio', score: this.keeper.view };
  }
  reset(car: CarSnapshot): void {
    this.keeper.reset(car);
  }
  step(frame: TelemetryFrame): void {
    this.keeper.step(frame);
  }
}
