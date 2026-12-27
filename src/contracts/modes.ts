import type { CarSnapshot, Pose, RawControls } from './car';
import type { ParamId, SetupParams } from './setup';
import type { TelemetryFrame, TelemetryLog } from './telemetry';
import type { Weather } from './world';

export type ModeId = 'livre' | 'escola' | 'desafio';

export interface ScoreView {
  total: number;
  /** Pontos do combo atual, ainda não garantidos. */
  combo: number;
  multiplier: number;
  best: number;
  /** Por que não está pontuando, ou por que o combo acabou. Vazio quando está tudo certo. */
  note: string;
}

export interface LessonDef {
  /** 1 a 9. */
  number: number;
  title: string;
  goal: string;
  /** Passos curtos, em ordem, para teclado e para toque. */
  steps: { keys: string; touch: string }[];
  /** Critério de conclusão em uma frase, com os números usados no código. */
  criterion: string;
  /** Efeito simplificado que a lição usa, se houver. */
  simplified?: string;
  trackId: string;
  weather: Weather;
  spawn: Pose;
  /** Ajuste próprio da lição (a 8 usa o Mal ajustado; a 9, o turbo grande). */
  setup?: Partial<SetupParams>;
}
export interface LessonView {
  def: LessonDef;
  phase: 'demonstracao' | 'pratica' | 'concluida';
  /** 0 a 1. */
  progress: number;
  /** O que fazer agora ou o que deu errado na última tentativa. */
  feedback: string;
}

export type ModeView =
  { mode: 'livre' } | { mode: 'escola'; lesson: LessonView } | { mode: 'desafio'; score: ScoreView };

/** Regras de um modo. O laço chama `step` a TELEMETRY_RATE; nada aqui altera a física. */
export interface GameMode {
  /** Objeto reaproveitado: ler, não guardar. */
  readonly view: ModeView;
  reset(car: CarSnapshot): void;
  step(frame: TelemetryFrame): void;
}

/** Dirige a demonstração de uma lição, com os mesmos comandos do jogador. Devolve falso ao terminar. */
export interface DemoDriver {
  control(car: CarSnapshot, out: RawControls): boolean;
}

export interface Evidence {
  label: string;
  value: string;
}
/** Explicação do treinador. Sem causa sustentada pelos dados, `rule` é `sem-causa`. */
export interface CoachMessage {
  rule: string;
  /** Instante que a mensagem explica (tempo da simulação, s). */
  time: number;
  title: string;
  text: string;
  evidence: Evidence[];
  suggestion?: { param: ParamId; direction: 'aumentar' | 'diminuir' };
  /** Só sem causa: o que a tentativa conseguiu e o próximo passo. */
  goal?: { done?: string; next: string };
}
export type Coach = (log: TelemetryLog, setup: SetupParams) => CoachMessage[];
