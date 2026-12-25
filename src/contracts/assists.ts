/** Cada ajuda liga ou desliga por inteiro (decisão 007). */
export interface AssistConfig {
  /** Tecla pede a variação do ângulo de drift; solta, segura o ângulo. */
  driftSteer: boolean;
  /** Limita o giro das rodas traseiras. */
  spinControl: boolean;
  /** Reduz o acelerador perto do ângulo de rodada. */
  angleLimit: boolean;
  /** Teclas viram movimentos graduais de volante e pedal. */
  smoothing: boolean;
  abs: boolean;
  autoGear: boolean;
}
export type AssistId = keyof AssistConfig;
export type AssistPreset = 'iniciante' | 'intermediario' | 'simulacao';

export const ASSIST_PRESETS: Record<AssistPreset, AssistConfig> = {
  iniciante: {
    driftSteer: true,
    spinControl: true,
    angleLimit: true,
    smoothing: true,
    abs: true,
    autoGear: true,
  },
  intermediario: {
    driftSteer: true,
    spinControl: false,
    angleLimit: false,
    smoothing: true,
    abs: true,
    autoGear: true,
  },
  simulacao: {
    driftSteer: false,
    spinControl: false,
    angleLimit: false,
    smoothing: false,
    abs: false,
    autoGear: false,
  },
};

/** Quanto a ajuda está interferindo agora. Alimenta o ícone do HUD e o aviso do Laboratório. */
export interface AssistReport {
  /** Diferença entre o esterço com e sem ajuda (rad). */
  steer: number;
  /** Fração do acelerador cortada, de 0 a 1. */
  throttleCut: number;
  /** Fração do freio cortada, de 0 a 1. */
  brakeCut: number;
}

export const createAssistReport = (): AssistReport => ({ steer: 0, throttleCut: 0, brakeCut: 0 });
