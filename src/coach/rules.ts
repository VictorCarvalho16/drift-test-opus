import {
  BASE_SETUP,
  msToKmh,
  type CoachMessage,
  type Evidence,
  type ParamId,
  type SetupParams,
} from '../contracts';
import { fr, RATE, type Drift, type Series, type Swap } from './series';
import { nf } from './text';

/** Limiares da seção 7 de docs/discovery/setup-and-teaching.md. Fração, graus, segundos e km/h. */
const LIMIT = {
  full: 0.85,
  floor: 0.95,
  late: 0.35,
  lock: 0.97,
  lockTime: 0.2,
  /** Ajuda do volante acima disto: o contraesterço não foi do jogador. */
  helped: 2,
  drop: 0.6,
  dropTime: 0.3,
  lazy: 0.3,
  lazyTime: 0.4,
  counter: 0.5,
  redRpm: 7200,
  /** Velocidade de entrada de referência: teto da lição 4. */
  entry: 55,
  /** Uso dos pneus dianteiros a partir do qual a frente escorrega. */
  front: 0.98,
  /** O documento pede 10° e 4 toques; neste carro, 4 toques em 2 s não passam de 9° de oscilação. */
  wobble: 7,
  presses: 3,
  /** Atrito que só existe no seco: medido, o seco chega a 1,07 ou mais e o molhado não passa de 0,66. */
  dry: 0.85,
  handTime: 0.9,
  handLoss: 12,
  swapTime: 1.8,
  revs: 800,
  /** Quanto o raio precisa crescer e o acelerador que "sobra": abaixo dele, a ajuda já está aliviando. */
  wider: 1.15,
  spare: 0.75,
  /** Curso até o batente (m) com 120 mm de altura; muda junto com a altura. */
  bump: 0.07,
} as const;

/** Ordem de quem fala primeiro (regra 5): rodada, início, manutenção, troca de lado, ajuste fino. */
export type Rank = 0 | 1 | 2 | 3 | 4 | 5;
export interface Finding extends CoachMessage {
  rank: Rank;
}
const pct = (x: number): string => `${nf(x * 100)}%`;
const sec = (x: number, d = 1): string => `${nf(x, d)} s`;
const deg = (x: number): string => `${nf(Math.abs(x))}°`;
const kmh = (ms: number): string => `${nf(msToKmh(ms))} km/h`;

export class Rules {
  readonly found: Finding[] = [];
  /** Fatos medidos sobre sintomas que nenhuma regra explicou. */
  readonly unexplained: { spun: boolean; time: number; fact: string; keep: string; evidence: Evidence[] }[] =
    [];

  constructor(
    private readonly s: Series,
    private readonly setup: SetupParams,
  ) {
    for (const d of s.drifts) {
      if (d.end === 'rodou') this.spin(d);
      else if (!this.wobble(d) && d.end === 'endireitou') this.died(d);
      this.opens(d);
    }
    for (const w of s.swaps) this.swap(w);
    this.noStart();
    this.handbrake();
    this.clutchKick();
    this.frontSlides();
    this.oneWheel();
  }

  private add(
    rank: Rank,
    rule: string,
    at: number,
    title: string,
    text: string,
    evidence: Evidence[],
    param?: ParamId,
    direction: 'aumentar' | 'diminuir' = 'aumentar',
  ): void {
    this.found.push({
      rank,
      rule,
      time: this.s.time[Math.min(this.s.n - 1, at)],
      title,
      text,
      evidence,
      ...(param ? { suggestion: { param, direction } } : {}),
    });
  }
  private open(at: number, fact: string, keep: string, evidence: Evidence[]): void {
    this.unexplained.push({
      spun: Math.abs(this.s.angle[at]) >= 60,
      time: this.s.time[Math.min(this.s.n - 1, at)],
      fact,
      keep,
      evidence,
    });
  }

  /** R1 a R5 e R17: o carro rodou. */
  private spin(d: Drift): void {
    const { s } = this;
    const { side, to } = d;
    let i70 = to;
    while (i70 > d.from && Math.abs(s.angle[i70 - 1]) >= 70) i70--;
    let i20 = i70;
    while (i20 > d.from && s.angle[i20 - 1] * side >= 20) i20--;
    const gas = s.mean(s.throttle, i70 - fr(0.6), i70);
    const asked = s.mean(s.gas, i70 - fr(0.6), i70);
    const evidence: Evidence[] = [
      { label: 'Ângulo', value: `passou de 90° em ${sec((to - i20) / RATE)}` },
      { label: 'Acelerador antes de rodar', value: pct(gas) },
    ];
    if (s.hitBetween(i20 - fr(2), to))
      return this.open(i70, 'houve uma batida logo antes de o carro rodar', 'a mesma entrada', evidence);

    // Rodou logo depois de trocar de lado
    const swap = s.swaps.find((w) => w.to === d.from);
    if (swap && to - swap.zero < fr(2) && this.earlyGas(swap, to)) return;
    const flick = this.flick(d);
    if (flick) return;

    const atLock = s.longest(i20, to, (i) => s.steer[i] * side <= -LIMIT.lock);
    let fixed = i20;
    while (fixed < to && s.key[fixed] * side > 0.1) fixed++;
    const late = (fixed - i20) / RATE;
    // Soltou a direção a tempo e o volante, mesmo assim, chegou ao batente
    const stuck = fixed < i70 && late <= LIMIT.late && atLock.length >= fr(LIMIT.lockTime);
    const causes: (() => void)[] = [];

    // Só culpa o pé se o acelerador cheio chegou mesmo ao carro
    if (gas > LIMIT.full && asked > LIMIT.full && !stuck)
      causes.push(() =>
        this.add(
          0,
          'R1',
          i70,
          'Acelerador demais',
          fixed >= i70
            ? 'Você rodou porque manteve o acelerador cheio e a direção para dentro com o carro já de lado. Solte os dois ao passar de 35°.'
            : 'Você rodou porque manteve o acelerador cheio com o carro já de lado. Solte por um instante ao passar de 35°.',
          fixed >= i70 ? [...evidence, { label: 'Direção para dentro', value: sec(late, 2) }] : evidence,
        ),
      );
    const drop = this.lift(i20, i70);
    if (drop >= 0)
      causes.push(() =>
        this.add(
          0,
          'R4',
          drop,
          'Soltou tudo de uma vez',
          `Você soltou o acelerador de uma vez com ${deg(s.angle[drop])} de ângulo. O peso foi para a frente e a traseira escapou. Alivie aos toques.`,
          [
            { label: 'Ângulo ao soltar', value: deg(s.angle[drop]) },
            { label: 'Do alívio até rodar', value: sec((to - drop) / RATE) },
          ],
        ),
      );
    // Com a ajuda no volante, o contraesterço não era trabalho do jogador
    const helped = s.mean(s.helped, i20, i70) > LIMIT.helped;
    if (!helped && late > LIMIT.late && gas <= LIMIT.full)
      causes.push(() =>
        this.add(
          0,
          'R2',
          fixed,
          'Correção tarde',
          `A correção veio ${sec(late)} depois do deslize: a direção continuou apertada para dentro. Solte assim que a traseira sair.`,
          [...evidence, { label: 'Atraso da correção', value: sec(late, 2) }],
        ),
      );
    if (stuck)
      causes.push(() =>
        this.add(
          0,
          'R3',
          atLock.end,
          'Faltou esterço',
          `Você corrigiu na hora certa, mas o volante já estava no batente por ${sec(atLock.length / RATE)}. Use menos ângulo ou mais esterço.`,
          [...evidence, { label: 'Volante no batente', value: sec(atLock.length / RATE, 2) }],
          'steerLockDeg',
        ),
      );
    const cause = causes[0];
    if (cause && causes.length === 1) return cause();
    if (causes.length > 1)
      return this.open(
        i70,
        'o carro rodou e duas causas apareceram ao mesmo tempo',
        'a direção e mudando só o acelerador',
        evidence,
      );
    if (this.bottomed(i70)) return;
    const cut = s.mean(s.cut, i20, i70);
    this.open(
      i70,
      cut > 0.2
        ? `o carro rodou mesmo com a ajuda cortando ${pct(cut)} do acelerador`
        : `o carro rodou com ${pct(gas)} de acelerador`,
      'a velocidade de entrada',
      [...evidence, { label: 'Cortado pela ajuda', value: pct(cut) }],
    );
  }

  /** Quadro em que o jogador soltou o acelerador de uma vez com o ângulo subindo; -1 se não soltou. */
  private lift(from: number, to: number): number {
    const { s } = this;
    for (let i = from; i < to; i++) {
      const before = Math.max(0, i - fr(LIMIT.dropTime));
      if (s.gas[before] - s.gas[i] > LIMIT.drop && Math.abs(s.angle[i]) > 20) {
        const soon = Math.min(to, i + fr(0.3));
        if (Math.abs(s.angle[soon]) > Math.abs(s.angle[i]) && s.mean(s.gas, i, to) < 0.3) return i;
      }
    }
    return -1;
  }

  /** R5: passou reto pelo meio e escorregou para o outro lado sem o jogador pedir. */
  private flick(d: Drift): boolean {
    const { s } = this;
    const swap = s.swaps.find((w) => w.to === d.from);
    if (!swap) return false;
    const reach = s.longest(swap.zero, Math.min(s.n, swap.zero + fr(1)), (i) => s.angle[i] * d.side >= 40);
    if (reach.length === 0) return false;
    // Tecla para o lado novo: antes do meio era contraesterço; depois do meio, é pedido de troca
    const before = s.longest(swap.zero - fr(0.8), swap.zero, (i) => s.key[i] * d.side > 0.3).length;
    const after = s.longest(swap.zero + fr(0.2), swap.zero + fr(0.6), (i) => s.key[i] * d.side > 0.3).length;
    if (before < fr(0.3) || after > fr(0.1)) return false;
    this.add(
      0,
      'R5',
      swap.zero,
      'Chicotada',
      `O carro chicoteou para o outro lado: o contraesterço ficou ${sec(before / RATE)} apertado. Solte antes de o carro ficar reto.`,
      [
        { label: 'Contraesterço antes de ficar reto', value: sec(before / RATE, 2) },
        { label: 'Ângulo do outro lado', value: `passou de 40° em menos de 1 s` },
      ],
    );
    return true;
  }

  /** R17: acelerou antes de o peso passar. */
  private earlyGas(w: Swap, to: number): boolean {
    const { s } = this;
    const early = s.longest(w.from - fr(0.3), w.zero, (i) => s.throttle[i] > 0.6 && s.gas[i] > 0.6).length;
    if (early < fr(0.3) || s.mean(s.key, w.from, w.zero) * w.side < 0.3) return false;
    let max = 0;
    for (let i = w.to; i < Math.min(s.n, to + 1); i++) max = Math.max(max, Math.abs(s.angle[i]));
    if (max < 55) return false;
    this.add(
      max >= 90 ? 0 : 3,
      'R17',
      w.zero,
      'Acelerou cedo na troca',
      `O acelerador veio ${sec(early / RATE)} antes de o peso passar, e o ângulo foi a ${deg(max)}. Espere o carro ficar reto.`,
      [
        { label: 'Acelerador antes do meio', value: sec(early / RATE, 2) },
        { label: 'Ângulo depois da troca', value: deg(max) },
      ],
    );
    return true;
  }

  private swap(w: Swap): void {
    const { s } = this;
    const next = s.drifts.find((d) => d.from === w.to);
    if (next?.end === 'rodou') return;
    if (next && this.flick(next)) return;
    if (this.earlyGas(w, w.to + fr(1.5))) return;
    const took = (w.to - w.from) / RATE;
    const idle = s.longest(w.from - fr(1), w.to, (i) => s.gas[i] < 0.2).length / RATE;
    if (took > LIMIT.swapTime && idle > 0.8)
      this.add(
        3,
        'R18',
        w.to,
        'Troca lenta',
        `A troca de lado levou ${sec(took)}, e você ficou ${sec(idle)} sem acelerar. Volte a acelerar logo depois do meio.`,
        [
          { label: 'Tempo da troca', value: sec(took, 2) },
          { label: 'Sem acelerar', value: sec(idle, 2) },
        ],
      );
  }

  /** R9 a R11: o drift acabou sem rodar. */
  private died(d: Drift): void {
    const { s } = this;
    const { side, to } = d;
    if (to - d.from < fr(0.6)) return;
    if (s.hitBetween(d.from - fr(1), to)) return;
    // O ângulo começou a cair aqui
    let top = to;
    while (top > d.from && Math.abs(s.angle[top - 1]) >= Math.abs(s.angle[top]) - 0.05) top--;
    top = Math.max(top, to - fr(2));
    const lifted = s.longest(top - fr(0.3), to, (i) => s.gas[i] < LIMIT.lazy).length;
    const counter = s.longest(top - fr(0.2), to, (i) => s.key[i] * side < -0.3).length;
    // Sem acelerar e sem pedir mais curva para o mesmo lado: quis parar o drift
    const wanted = s.longest(
      to - fr(0.3),
      to + fr(0.8),
      (i) => s.key[i] * side > 0.3 && s.gas[i] > 0.3,
    ).length;
    if (lifted > fr(LIMIT.lazyTime) && wanted < fr(0.2)) return;
    const evidence: Evidence[] = [
      { label: 'Duração do drift', value: sec((to - d.from) / RATE) },
      { label: 'Ângulo antes de cair', value: deg(s.angle[top]) },
    ];
    const byLift = lifted > fr(LIMIT.lazyTime);
    const byKey = counter > fr(LIMIT.counter);
    if (byLift && !byKey)
      return this.add(
        2,
        'R10',
        to,
        'Faltou acelerador',
        `O carro endireitou quando você ficou ${sec(lifted / RATE)} sem acelerar. Use toques mais próximos.`,
        [...evidence, { label: 'Sem acelerar', value: sec(lifted / RATE, 2) }],
      );
    if (byKey && !byLift)
      return this.add(
        2,
        'R11',
        to,
        'Contraesterço demais',
        `Você segurou a direção contrária por ${sec(counter / RATE)} e o carro endireitou. Solte antes.`,
        [...evidence, { label: 'Direção contrária', value: sec(counter / RATE, 2) }],
      );
    if (byKey && byLift) return;
    const cut = s.mean(s.cut, to - fr(1), to);
    if (
      s.mean(s.throttle, to - fr(1), to) > LIMIT.floor &&
      s.mean(s.rear, to - fr(0.3), to) < s.mean(s.rear, to - fr(1), to - fr(0.7))
    )
      return this.add(
        2,
        'R9',
        to,
        'Faltou força',
        'Você fez certo, mas o motor não sustentou esse ângulo. Use menos ângulo ou uma marcha menor.',
        [
          ...evidence,
          { label: 'Acelerador no último segundo', value: pct(s.mean(s.throttle, to - fr(1), to)) },
        ],
      );
    // R14: a direção foi e voltou várias vezes, e as idas para o lado contrário somadas derrubaram o ângulo
    const presses = this.presses(to - fr(2), to);
    let against = 0;
    for (let i = Math.max(0, to - fr(2)); i < to; i++) if (s.key[i] * side < -0.3) against++;
    if (presses >= LIMIT.presses && against >= fr(LIMIT.counter))
      return this.add(
        2,
        'R14',
        to,
        'Direção de um lado para o outro',
        `O drift acabou depois de ${presses} toques na direção em 2 s, com ${sec(against / RATE)} para o lado contrário. Dê toques curtos e espere o carro responder.`,
        [
          ...evidence,
          { label: 'Toques na direção em 2 s', value: String(presses) },
          { label: 'Direção contrária', value: sec(against / RATE, 2) },
        ],
      );
    if (this.bottomed(to)) return;
    this.open(
      to,
      cut > 0.2
        ? `o drift acabou enquanto a ajuda cortava ${pct(cut)} do acelerador`
        : `o drift acabou depois de ${sec((to - d.from) / RATE)}`,
      'o acelerador',
      [...evidence, { label: 'Cortado pela ajuda', value: pct(cut) }],
    );
  }

  /** Toques na direção: cada vez que uma tecla é apertada ou trocada pela outra. */
  private presses(from: number, to: number): number {
    const { key } = this.s;
    let n = 0;
    let last = 0;
    for (let k = Math.max(0, from); k < Math.min(this.s.n, to); k++) {
      const now = Math.abs(key[k]) > 0.3 ? Math.sign(key[k]) : 0;
      if (now !== 0 && now !== last) n++;
      last = now;
    }
    return n;
  }
  /** R14: ângulo oscilando com muitas trocas de tecla. */
  private wobble(d: Drift): boolean {
    const { s } = this;
    const w = fr(2);
    // A oscilação também derruba o drift: olha até 1 s depois do fim dele
    const end = Math.min(s.n, d.end === 'endireitou' ? d.to + fr(1) : d.to);
    for (let i = d.from + fr(0.3); i + w <= end; i += fr(0.1)) {
      const spread = s.spread(s.angle, i, i + w);
      if (spread <= LIMIT.wobble) continue;
      const presses = this.presses(i, i + w);
      if (presses < LIMIT.presses || s.reversals(s.angle, i, i + w, 8) < 2) continue;
      this.add(
        2,
        'R14',
        i + w,
        'Ângulo balançando',
        `O ângulo oscilou ${deg(spread)} com ${presses} toques na direção em 2 s. Dê toques curtos e espere o carro responder.`,
        [
          { label: 'Oscilação do ângulo', value: deg(spread) },
          { label: 'Toques na direção em 2 s', value: String(presses) },
        ],
      );
      return true;
    }
    return false;
  }

  /** R20: bom ângulo, mas a linha abre. */
  private opens(d: Drift): void {
    const { s } = this;
    if (d.to - d.from < fr(3)) return;
    const a = Math.max(d.from + fr(0.8), d.to - fr(5));
    const b = d.end === 'fim' ? d.to : d.to - fr(0.5);
    if (b - a < fr(2)) return;
    const mean = Math.abs(s.mean(s.angle, a, b));
    if (mean < 20 || mean > 40 || s.spread(s.angle, a, b) > 5) return;
    const third = Math.floor((b - a) / 3);
    const first = this.radius(a, a + third);
    const last = this.radius(b - third, b);
    const gas = s.mean(s.throttle, a, b);
    if (last < first * LIMIT.wider || last > 200 || gas < LIMIT.spare || s.mean(s.front, a, b) >= LIMIT.floor)
      return;
    this.add(
      4,
      'R20',
      b,
      'A linha abriu',
      `O ângulo está ótimo (${deg(mean)}), mas a linha abriu de ${nf(first)} para ${nf(last)} m de raio: sobrou acelerador. Alivie um pouco.`,
      [
        { label: 'Ângulo médio', value: deg(mean) },
        { label: 'Raio da curva', value: `${nf(first)} → ${nf(last)} m` },
        { label: 'Acelerador médio', value: pct(gas) },
      ],
    );
  }
  /** Raio médio da trajetória (m). */
  private radius(from: number, to: number): number {
    const { s } = this;
    let turned = 0;
    for (let i = from + 1; i < to; i++) {
      const d = s.course[i] - s.course[i - 1];
      turned += d - Math.PI * 2 * Math.round(d / (Math.PI * 2));
    }
    return (s.mean(s.speed, from, to) * (to - from)) / RATE / Math.max(1e-3, Math.abs(turned));
  }

  /** R21: a suspensão chegou ao fim do curso logo antes. */
  private bottomed(at: number): boolean {
    const { s } = this;
    let max = 0;
    for (let i = Math.max(0, at - fr(0.2)); i <= at && i < s.n; i++) max = Math.max(max, s.travel[i]);
    const bump = LIMIT.bump + (this.setup.rideHeightMm - BASE_SETUP.rideHeightMm) / 1000;
    if (max < bump * 0.98) return false;
    this.add(
      4,
      'R21',
      at,
      'Suspensão no fim do curso',
      'A suspensão bateu no fim do curso e o pneu perdeu apoio. Suba o carro 10 mm ou use molas 10% mais duras.',
      [{ label: 'Curso usado', value: `${nf(max * 1000)} de ${nf(bump * 1000)} mm` }],
      'rideHeightMm',
    );
    return true;
  }

  /** O drift acabou agora há pouco e a tecla continua apertada: é o resto dele, não uma entrada nova. */
  private leftover(at: number): boolean {
    return this.s.drifts.some((d) => d.to <= at && at - d.to < fr(2.5));
  }
  /** R6 a R8: virou e acelerou, e a traseira não soltou. */
  private noStart(): void {
    const { s } = this;
    let from = -1;
    for (let i = 0; i <= s.n; i++) {
      const trying =
        i < s.n &&
        Math.abs(s.key[i]) > 0.5 &&
        s.gas[i] > 0.3 &&
        s.speed[i] > 5 &&
        s.speed[i] < 22 &&
        Math.abs(s.angle[i]) < 12 &&
        s.hand[i] < 0.5 &&
        s.clutch[i] < 0.5 &&
        !s.lost[i];
      if (trying) {
        if (from < 0) from = i;
        continue;
      }
      const a = from;
      from = -1;
      if (a < 0 || i - a < fr(1.5)) continue;
      // Soltou logo depois: a tentativa deu certo
      if (s.drifts.some((d) => d.from >= a && d.from <= i + fr(1))) continue;
      if (this.leftover(a)) continue;
      // Tentou o tranco ou o freio de mão agora há pouco: quem explica são R15, R16 e R19
      const other = (k: number): boolean => s.clutch[k] > 0.5 || s.hand[k] > 0.5;
      if (s.longest(a - fr(2), i + fr(0.1), other).length > 0) continue;
      const use = s.mean(s.rear, a + fr(0.5), i);
      if (use >= LIMIT.floor) continue;
      let gas = 0;
      for (let k = a; k < i; k++) gas = Math.max(gas, s.gas[k]);
      const cut = s.mean(s.cut, a + fr(0.5), i);
      const evidence: Evidence[] = [
        { label: 'Acelerador máximo', value: pct(gas) },
        { label: 'Uso dos pneus traseiros', value: pct(use) },
      ];
      if (gas < 0.7) {
        this.add(
          1,
          'R6',
          i,
          'Faltou acelerador',
          `Faltou acelerador para soltar a traseira: o máximo foi ${pct(gas)}. Segure o acelerador por mais tempo.`,
          evidence,
        );
        continue;
      }
      const full = s.longest(a, i, (k) => s.throttle[k] > LIMIT.floor);
      if (full.length < fr(1)) {
        this.open(
          i,
          cut > 0.2
            ? `a traseira não soltou enquanto a ajuda cortava ${pct(cut)} do acelerador`
            : `a traseira não soltou a ${kmh(s.speed[a])}`,
          'o acelerador cheio por mais de 1 s',
          [...evidence, { label: 'Cortado pela ajuda', value: pct(cut) }],
        );
        continue;
      }
      const rpm = s.mean(s.rpm, full.end - fr(1), full.end);
      evidence.push({ label: 'Giro do motor', value: `${nf(rpm)} rpm` });
      // Em 2ª não há marcha menor que ajude a derrapar
      if (rpm < LIMIT.redRpm / 2 && s.gear[a] > 2)
        this.add(
          1,
          'R7',
          i,
          'Motor em baixa rotação',
          `O motor estava a ${nf(rpm)} rpm, baixo para esta marcha. Reduza uma marcha antes de virar.`,
          evidence,
          'finalDrive',
        );
      else
        this.add(
          1,
          'R8',
          i,
          'Aderência demais atrás',
          'Os pneus de trás grudam mais do que o motor consegue soltar. Use o freio de mão ou um tranco para começar.',
          evidence,
          // No molhado, o composto menor gruda mais: só sugere quando o atrito prova que o piso está seco
          this.setup.compoundRear > 1 && s.grip > LIMIT.dry ? 'compoundRear' : undefined,
          'diminuir',
        );
    }
  }

  /** R15 e R16. */
  private handbrake(): void {
    const { s } = this;
    let from = -1;
    for (let i = 0; i <= s.n; i++) {
      const on = i < s.n && s.hand[i] > 0.5 && !s.lost[i];
      if (on) {
        if (from < 0) from = i;
        continue;
      }
      const a = from;
      from = -1;
      if (a <= 0 || i >= s.n || s.speed[a] < 6 || Math.abs(s.angle[a]) > 15) continue;
      const pulled = (i - a) / RATE;
      const lost = msToKmh(s.speed[a] - s.speed[i]);
      if (pulled > LIMIT.handTime && lost > LIMIT.handLoss) {
        this.add(
          1,
          'R15',
          i,
          'Freio de mão longo',
          `O freio de mão ficou puxado por ${sec(pulled)} e roubou ${nf(lost)} km/h. Solte assim que a traseira escorregar.`,
          [
            { label: 'Freio de mão', value: sec(pulled, 2) },
            { label: 'Velocidade perdida', value: `${nf(lost)} km/h` },
          ],
        );
        continue;
      }
      const started = s.drifts.some((d) => d.from >= a && d.from <= i + fr(1.5));
      const turning = s.longest(a, a + fr(0.15), (k) => Math.abs(s.key[k]) > 0.3).length > 0;
      if (!started && !turning && Math.abs(s.yaw[a]) < 10 && pulled > 0.1)
        this.add(
          1,
          'R16',
          a,
          'Puxou antes de virar',
          'Você puxou o freio de mão antes de virar, e a traseira não teve para onde ir. Vire e depois puxe.',
          [
            { label: 'Giro do carro ao puxar', value: `${nf(Math.abs(s.yaw[a]))}°/s` },
            { label: 'Freio de mão', value: sec(pulled, 2) },
          ],
        );
    }
  }

  /** R19: toque na embreagem que não virou tranco. */
  private clutchKick(): void {
    const { s } = this;
    let from = -1;
    for (let i = 0; i < s.n; i++) {
      if (s.clutch[i] > 0.5 && !s.lost[i]) {
        if (from < 0) from = i;
        continue;
      }
      const a = from;
      from = -1;
      if (a <= 0 || i - a > fr(1)) continue;
      let top = 0;
      for (let k = a; k <= Math.min(s.n - 1, i + fr(0.1)); k++) top = Math.max(top, s.rpm[k]);
      const revs = top - s.rpm[a];
      const gas = s.mean(s.gas, a, i);
      const peak = Math.min(s.n, i + fr(0.8));
      let rise = 0;
      for (let k = i; k < peak; k++) rise = Math.max(rise, Math.abs(s.angle[k]) - Math.abs(s.angle[a]));
      if (rise >= 10 || (revs >= LIMIT.revs && gas >= 0.6)) continue;
      this.add(
        1,
        'R19',
        i,
        'Embreagem sem tranco',
        gas < 0.6
          ? 'O giro não subiu porque o acelerador estava solto, então não houve tranco. Mantenha o acelerador durante o toque na embreagem.'
          : `O giro subiu só ${nf(revs)} rpm, então não houve tranco. Segure a embreagem um pouco mais.`,
        [
          { label: 'Giro ganho', value: `${nf(Math.max(0, revs))} rpm` },
          { label: 'Acelerador', value: pct(gas) },
        ],
      );
    }
  }

  /** R12 e R13: a frente escorrega antes da traseira. */
  private frontSlides(): void {
    const { s } = this;
    const slow: number[] = [];
    let from = -1;
    for (let i = 0; i <= s.n; i++) {
      const on =
        i < s.n &&
        Math.abs(s.key[i]) > 0.5 &&
        !s.lost[i] &&
        s.front[i] >= LIMIT.front &&
        s.rear[i] < LIMIT.full &&
        Math.abs(s.angle[i]) < 12 &&
        s.speed[i] > 8;
      if (on) {
        if (from < 0) from = i;
        continue;
      }
      const a = from;
      from = -1;
      if (a < 0 || i - a < fr(0.4) || this.leftover(a)) continue;
      if (msToKmh(s.speed[a]) <= LIMIT.entry * 1.1) {
        // Só conta como tentativa de entrada: com acelerador e sem drift em seguida
        const tried = s.mean(s.gas, a, i) > 0.5 && !s.drifts.some((d) => d.from >= a && d.from < i + fr(1.5));
        if (tried) slow.push(a);
        continue;
      }
      this.add(
        1,
        'R12',
        a,
        'Entrou rápido demais',
        `Você entrou a ${kmh(s.speed[a])} e a frente escorregou. Freie antes de virar.`,
        [
          { label: 'Velocidade ao virar', value: kmh(s.speed[a]) },
          { label: 'Uso dos pneus dianteiros', value: pct(s.mean(s.front, a, i)) },
          { label: 'Uso dos pneus traseiros', value: pct(s.mean(s.rear, a, i)) },
        ],
      );
    }
    // Com a frente e a traseira equilibradas, quem satura a frente é a tecla no fundo, não o ajuste
    const { arbFront, arbRear, springFront, springRear } = this.setup;
    const stiffBar = arbFront - arbRear >= 200;
    if (slow.length < 3 || (!stiffBar && springFront - springRear < 40)) return;
    const a = slow[slow.length - 1];
    this.add(
      4,
      'R13',
      a,
      'A frente solta primeiro',
      `A frente soltou antes da traseira ${slow.length} vezes, mesmo na velocidade certa. Ela está rígida demais: amacie ${stiffBar ? 'a barra' : 'a mola'} dianteira.`,
      [
        { label: 'Vezes', value: String(slow.length) },
        { label: 'Velocidade ao virar', value: kmh(s.speed[a]) },
      ],
      stiffBar ? 'arbFront' : 'springFront',
      'diminuir',
    );
  }

  /** R22: só uma roda traseira gira, com diferencial aberto. */
  private oneWheel(): void {
    const { s } = this;
    if (this.setup.diff !== 'open') return;
    const run = s.longest(0, s.n, (i) => s.apart[i] > 0.4 && s.throttle[i] > 0.5 && s.hand[i] < 0.5);
    if (run.length < fr(0.5)) return;
    this.add(
      4,
      'R22',
      run.end,
      'Só uma roda traseira gira',
      `Só uma roda traseira girou em falso por ${sec(run.length / RATE)}: o diferencial está aberto. A outra não recebe mais força do que ela. O LSD liga as duas.`,
      [
        { label: 'Tempo com uma roda só', value: sec(run.length / RATE) },
        { label: 'Diferença de giro', value: pct(s.mean(s.apart, run.end - run.length, run.end)) },
      ],
      'diff',
    );
  }

  /** R24: o melhor drift da gravação, se foi bom. */
  praise(): Finding | null {
    const { s } = this;
    let best: Drift | null = null;
    for (const d of s.drifts)
      if (d.end !== 'rodou' && (!best || d.to - d.from > best.to - best.from)) best = d;
    if (!best || best.to - best.from < fr(4)) return null;
    const a = best.from + fr(0.5);
    const mean = Math.abs(s.mean(s.angle, a, best.to));
    const spread = s.spread(s.angle, a, best.to);
    if (mean < 18 || mean > 48 || spread > 9) return null;
    const time = (best.to - best.from) / RATE;
    this.add(
      5,
      'R24',
      best.to,
      'Boa execução',
      `Você segurou ${deg(mean)} por ${sec(time)}, com o ângulo variando só ${deg(spread)}.`,
      [
        { label: 'Duração', value: sec(time) },
        { label: 'Ângulo médio', value: deg(mean) },
        { label: 'Oscilação', value: deg(spread) },
      ],
    );
    return this.found[this.found.length - 1];
  }
}
