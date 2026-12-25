import type { DemoDriver, LessonDef, TelemetryFrame } from '../../contracts';
import type { DriftMeter } from '../drift';

/** Confere o critério de uma lição quadro a quadro, a TELEMETRY_RATE. */
export interface LessonCheck {
  /** 0 a 1. Só chega a 1 junto com `done`. */
  progress: number;
  /** Frase curta: o que fazer agora ou o que faltou. Só muda quando algo acontece. */
  feedback: string;
  done: boolean;
  step(frame: TelemetryFrame, drift: DriftMeter): void;
}

export interface Lesson {
  def: LessonDef;
  check: LessonCheck;
  /** Demonstração que cumpre o critério. Lê `check` para saber o que a lição está pedindo. */
  demo: DemoDriver | null;
}

/** Acertos nas últimas `size` tentativas. */
export class Tries {
  private readonly last: boolean[] = [];
  constructor(private readonly size = 5) {}
  add(ok: boolean): void {
    this.last.push(ok);
    if (this.last.length > this.size) this.last.shift();
  }
  get hits(): number {
    let n = 0;
    for (const ok of this.last) if (ok) n++;
    return n;
  }
}

/** Número em português, com casas fixas. */
export const nf = (x: number, digits = 0): string => x.toFixed(digits).replace('.', ',');
