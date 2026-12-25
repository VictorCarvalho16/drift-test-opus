import type { CoachMessage, ParamId, SetupParams } from '../contracts';
import { unknown } from './text';

/** Rodada e afins: podem falar na primeira vez. */
const AT_ONCE = new Set(['R1', 'R2', 'R3', 'R4', 'R5', 'R17', 'R24']);
/** Erros de condução: enquanto aparecem, não se mexe no carro. */
const TECHNIQUE = new Set([
  'R1',
  'R2',
  'R4',
  'R5',
  'R6',
  'R10',
  'R11',
  'R12',
  'R14',
  'R15',
  'R16',
  'R17',
  'R18',
  'R19',
]);
const MEMORY = 3;

/**
 * Escolhe uma mensagem por tentativa (seção 7, "quando uma regra pode falar"): o sintoma precisa aparecer
 * em 2 das 3 últimas, e ajuste só é sugerido depois de 2 tentativas sem erro de condução.
 */
export class CoachSession {
  private readonly tries: string[][] = [];
  private setup: SetupParams | null = null;

  reset(): void {
    this.tries.length = 0;
    this.setup = null;
  }

  add(messages: readonly CoachMessage[], setup: SetupParams): CoachMessage {
    const changed = this.setup
      ? (Object.keys(setup) as ParamId[]).filter((k) => setup[k] !== this.setup![k])
      : [];
    this.setup = { ...setup };
    // Outro carro: o que se repetia antes não prova nada agora
    if (changed.length > 0) this.tries.length = 0;
    this.tries.push(messages.map((m) => m.rule));
    if (this.tries.length > MEMORY) this.tries.shift();

    const pick = messages.find((m) => AT_ONCE.has(m.rule) || this.times(m.rule) >= 2);
    if (pick && (AT_ONCE.has(pick.rule) || changed.length < 2)) return this.trim(pick);
    if (changed.length >= 2) {
      const time = messages[0]?.time ?? 0;
      return {
        rule: 'R23',
        time,
        title: 'Mudou mais de um ajuste',
        text: `Você mudou ${changed.length} ajustes de uma vez. Mesmo que o carro tenha mudado, não dá para saber qual causou. Mude um por vez.`,
        evidence: [{ label: 'Ajustes mudados', value: String(changed.length) }],
      };
    }
    const first = messages[0];
    if (!first) return unknown(0, 'não houve tentativa de drift', 'a velocidade de entrada', []);
    if (first.rule === 'sem-causa') return first;
    return unknown(
      first.time,
      `apareceu um sinal só uma vez (${first.title.toLowerCase()})`,
      'a mesma entrada',
      first.evidence,
    );
  }

  private times(rule: string): number {
    return this.tries.filter((t) => t.includes(rule)).length;
  }
  private trim(m: CoachMessage): CoachMessage {
    if (!m.suggestion) return m;
    const recent = this.tries.slice(-2);
    const clean = recent.length === 2 && recent.every((t) => !t.some((r) => TECHNIQUE.has(r)));
    if (clean) return m;
    return { rule: m.rule, time: m.time, title: m.title, text: m.text, evidence: m.evidence };
  }
}
