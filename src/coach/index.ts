import type { Coach, CoachMessage, SetupParams, TelemetryLog } from '../contracts';
import { Rules, type Finding } from './rules';
import { fr, RATE, Series } from './series';
import { nf, unknown } from './text';

/** Menos que isto não dá para dizer nada (s). */
const SHORTEST = 2;

/**
 * Explica uma gravação. Devolve as mensagens em ordem de importância: a interface mostra a primeira.
 * Sem causa sustentada pelos números, devolve uma única mensagem `sem-causa` com um fato medido.
 */
export const coach: Coach = (log: TelemetryLog, setup: SetupParams): CoachMessage[] => {
  if (log.length < fr(SHORTEST))
    return [
      unknown(0, 'a gravação é curta demais', 'o carro andando por alguns segundos', [
        { label: 'Gravado', value: `${nf(log.length / RATE, 1)} s` },
      ]),
    ];
  const s = new Series(log);
  const end = s.time[s.n - 1];
  if (s.broken)
    return [
      unknown(end, 'a gravação tem falhas no meio', 'a mesma entrada', [
        { label: 'Gravado', value: `${nf(log.length / RATE, 1)} s` },
      ]),
    ];
  const rules = new Rules(s, setup);
  if (rules.found.length === 0 && rules.unexplained.length === 0) rules.praise();
  if (rules.found.length > 0) return tidy(rules.found);

  const last = rules.unexplained[rules.unexplained.length - 1];
  if (last) return [unknown(last.time, last.fact, last.keep, last.evidence)];
  let max = 0;
  for (let i = 0; i < s.n; i++) if (Math.abs(s.angle[i]) < 90) max = Math.max(max, Math.abs(s.angle[i]));
  return [
    unknown(end, `o maior ângulo foi ${nf(max)}°`, 'a velocidade de entrada', [
      { label: 'Maior ângulo', value: `${nf(max)}°` },
      { label: 'Gravado', value: `${nf(s.n / RATE)} s` },
    ]),
  ];
};

/** Uma mensagem por regra, a mais recente; as mais graves primeiro. */
function tidy(found: Finding[]): CoachMessage[] {
  const latest = new Map<string, Finding>();
  for (const f of found) latest.set(f.rule, f);
  return [...latest.values()]
    .sort((a, b) => a.rank - b.rank || b.time - a.time)
    .map((f) => ({
      rule: f.rule,
      time: f.time,
      title: f.title,
      text: f.text,
      evidence: f.evidence,
      ...(f.suggestion ? { suggestion: f.suggestion } : {}),
    }));
}

export { CoachSession } from './session';
