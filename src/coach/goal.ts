import type { CoachMessage, TelemetryLog } from '../contracts';
import { RATE, Series } from './series';
import { nf } from './text';

/** A faixa que o painel chama de "Ângulo bom" (graus) e a velocidade mínima de um drift (m/s). */
const BAND = { from: 20, to: 45, speed: 10 / 3.6 };
/** Sequência menor que isto ainda não é conquista (s). */
const SHORTEST_RUN = 0.5;
/** A partir desta sequência, a meta deixa de ser o tempo (s). */
const LONG_RUN = 8;

/**
 * Quando não há causa a explicar, diz o que a tentativa conseguiu e qual é o próximo passo.
 * Mede só a gravação recebida: nunca mistura com as tentativas anteriores.
 */
export function withGoal(m: CoachMessage, log: TelemetryLog): CoachMessage {
  return m.rule === 'sem-causa' ? { ...m, goal: goalOf(new Series(log)) } : m;
}

function goalOf(s: Series): NonNullable<CoachMessage['goal']> {
  let total = 0;
  let longest = 0;
  let run = 0;
  let side = 0;
  for (let i = 0; i < s.n; i++) {
    const a = Math.abs(s.angle[i]);
    const inBand = !s.broken && a >= BAND.from && a <= BAND.to && s.speed[i] > BAND.speed;
    // Trocar de lado de um quadro para o outro começa outra sequência
    if (inBand && Math.sign(s.angle[i]) !== side) run = 0;
    side = Math.sign(s.angle[i]);
    run = inBand ? run + 1 : 0;
    if (inBand) total++;
    longest = Math.max(longest, run);
  }
  const best = longest / RATE;
  if (best < SHORTEST_RUN)
    return { next: 'Próxima meta: segurar o ângulo entre 20° e 45° por 2 segundos seguidos.' };
  return {
    done: `Você segurou ${nf(best, 1)} s seguidos entre 20° e 45°, de ${nf(total / RATE, 1)} s na faixa nesta tentativa.`,
    next:
      best < LONG_RUN
        ? `Próxima meta: ${Math.floor(best) + 1} s seguidos.`
        : 'Próxima meta: trocar de lado sem perder o drift.',
  };
}
