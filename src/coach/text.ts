import type { CoachMessage, Evidence } from '../contracts';

/** Número em português, com casas fixas. */
export const nf = (x: number, digits = 0): string => x.toFixed(digits).replace('.', ',');

/** A resposta honesta quando os números não apontam uma causa: um fato medido, nunca um palpite. */
export function unknown(time: number, fact: string, keep: string, evidence: Evidence[]): CoachMessage {
  return {
    rule: 'sem-causa',
    time,
    title: 'Sem causa clara',
    text: `Não consegui identificar a causa desta vez. Vi que ${fact}. Tente de novo mantendo ${keep} igual.`,
    evidence,
  };
}
