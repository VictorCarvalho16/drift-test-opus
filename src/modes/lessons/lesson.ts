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
  /** O carro voltou à largada: esquece a tentativa em curso e mantém os acertos. */
  restart(): void;
}

export interface Lesson {
  def: LessonDef;
  check: LessonCheck;
  /** Demonstração que cumpre o critério. Lê `check` para saber o que a lição está pedindo. */
  demo: DemoDriver | null;
  /** Critério usado só na demonstração, quando o da prática a deixaria longa demais. */
  demoCheck?: LessonCheck;
  /** O que reparar na demonstração, quando ela não cumpre o critério e só mostra algo. */
  watch?: string;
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
