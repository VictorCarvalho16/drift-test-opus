import type { AssistConfig, Comparison, Run, SetupParams, TrackDef, Weather } from '../contracts';
import { compareRuns, MIN_RUNS, sectionFor } from '../modes';
import { restoreRun, storeRun, type SavedComparison } from './ab-store';
import type { AbState, AbStep } from '../ui';

/** Passadas guardadas por lado: as mais novas substituem as antigas. */
const KEEP = 5;
const same = (a: object, b: object): boolean =>
  Object.entries(a).every(([k, v]) => (b as Record<string, unknown>)[k] === v);

export interface AbPlace {
  track: TrackDef;
  weather: Weather;
  setup: SetupParams;
  assists: AssistConfig;
  /** Em uma lição, com o carro da lição: não entra na comparação. */
  lesson?: boolean;
}

/** Comparação guiada: passadas com o ajuste A, uma mudança, passadas com o ajuste B. */
export class AbTest {
  private home: AbPlace | null = null;
  a: Run[] = [];
  b: Run[] = [];
  private result: Comparison | null = null;

  warning = '';
  snapshot(): SavedComparison | null {
    if (!this.home) return null;
    return {
      version: 1,
      home: { ...this.home, track: this.home.track.id },
      a: this.a.map(storeRun),
      b: this.b.map(storeRun),
    };
  }
  restore(saved: SavedComparison, tracks: Record<string, TrackDef>): void {
    try {
      if (
        saved.version !== 1 ||
        !Object.hasOwn(tracks, saved.home.track) ||
        saved.a.length > KEEP ||
        saved.b.length > KEEP
      )
        throw new Error();
      const track = tracks[saved.home.track];
      const home = { ...saved.home, track };
      const a = saved.a.map(restoreRun),
        b = saved.b.map(restoreRun);
      if (
        !home.setup ||
        !home.assists ||
        !['seco', 'molhado'].includes(home.weather) ||
        (b.length && a.length < MIN_RUNS)
      )
        throw new Error();
      for (const r of [...a, ...b]) {
        if (
          r.trackId !== track.id ||
          r.weather !== home.weather ||
          !same(home.assists, r.assists) ||
          !same(a.includes(r) ? home.setup : b[0].setup, r.setup)
        )
          throw new Error();
      }
      const result = b.length ? compareRuns(a, b, track) : null;
      if (result?.rows.length === 0) throw new Error();
      this.home = home;
      this.a = a;
      this.b = b;
      this.result = result;
    } catch {
      this.warning = 'A comparação salva é antiga ou inválida e foi ignorada. Comece uma nova.';
    }
  }
  get active(): boolean {
    return this.home !== null;
  }
  start(home: AbPlace): void {
    this.reset();
    this.home = { ...home, setup: { ...home.setup }, assists: { ...home.assists } };
  }
  reset(): void {
    this.home = this.result = null;
    this.a = [];
    this.b = [];
  }

  /** O que falta fazer, dado o ajuste em uso. */
  step(setup: SetupParams): AbStep {
    if (!this.home) return 'inicio';
    const onA = same(this.a[0]?.setup ?? this.home.setup, setup);
    if (this.a.length < MIN_RUNS) return 'a';
    if (this.b.length >= MIN_RUNS) return 'pronto';
    return onA ? 'mudar' : 'b';
  }
  /** Por que uma passada feita agora não contaria. */
  blocked(now: AbPlace): string {
    const { home } = this;
    if (!home) return '';
    if (now.lesson)
      return 'Você está em uma lição, com o carro dela. Volte ao Treino Livre para continuar a comparação.';
    if (home.track.id !== now.track.id || home.weather !== now.weather)
      return `Esta comparação começou em outro lugar: ${this.where}. Volte para lá ou recomece do zero.`;
    if (!same(home.assists, now.assists))
      return 'As ajudas de agora não são as mesmas do lado A. Volte às mesmas ajudas ou recomece do zero.';
    const setupA = this.a[0]?.setup ?? home.setup;
    if (this.a.length > 0 && this.a.length < MIN_RUNS && !same(setupA, now.setup))
      return 'O ajuste mudou antes de o lado A ficar pronto. Volte ao ajuste A ou recomece do zero.';
    return '';
  }
  private get where(): string {
    const { home } = this;
    return home ? `${home.track.name}, ${home.weather === 'seco' ? 'seco' : 'molhado'}` : '';
  }

  /** Guarda a passada do lado certo. Devolve o aviso para a tela; vazio quando não há comparação. */
  add(run: Run, now: AbPlace, onRecorded?: () => void): string {
    if (!this.home || now.lesson) return '';
    const why = this.blocked(now);
    if (why) return `Passada fora da comparação. ${why}`;
    // Mudou o ajuste antes da primeira passada: este é o A
    if (this.a.length === 0) this.home = { ...this.home, setup: run.setup };
    const isA = same(this.home.setup, run.setup);
    let side = isA ? this.a : this.b;
    let restarted = '';
    if (!isA && side.length > 0 && !same(side[0].setup, run.setup)) {
      this.b = side = [];
      restarted = ' O ajuste mudou de novo: o lado B recomeçou.';
    }
    const { track } = this.home;
    const probe = [...side, run];
    // Dois lados iguais só falham quando as passadas não combinam entre si
    const other = isA ? this.b : this.a;
    const all = compareRuns(probe, other.length ? other : probe, track);
    if (all.rows.length === 0) return `Passada fora da comparação. ${all.missing}`;
    side.push(run);
    if (side.length > KEEP) side.shift();
    this.result = this.b.length ? compareRuns(this.a, this.b, track) : null;
    onRecorded?.();
    const n = Math.min(side.length, MIN_RUNS);
    const next =
      side.length !== MIN_RUNS
        ? ''
        : isA
          ? this.b.length < MIN_RUNS
            ? ' Lado A pronto: abra os Ajustes e mude um item só.'
            : ''
          : ' Comparação pronta: veja em Comparar.';
    return `Lado ${isA ? 'A' : 'B'}: passada ${n} de ${MIN_RUNS} gravada.${next}${restarted}`;
  }

  view(now: AbPlace): AbState {
    const { home, a, b } = this;
    const track = home?.track ?? now.track;
    return {
      warning: this.warning,
      step: this.step(now.setup),
      need: MIN_RUNS,
      a: { count: a.length, setup: home ? (a[0]?.setup ?? home.setup) : null },
      b: { count: b.length, setup: b[0]?.setup ?? null },
      where: `${sectionFor(track)?.name ?? ''} · ${this.where}`,
      how: sectionFor(track)?.how ?? '',
      blocked: this.blocked(now),
      result: this.result,
    };
  }
  /** Linha curta para o painel durante a condução. */
  hint(now: AbPlace): string {
    if (!this.home || now.lesson) return '';
    if (this.blocked(now)) return 'Comparação A/B parada. Veja o motivo em Comparar.';
    const step = this.step(now.setup);
    if (step === 'a') return `Comparação: lado A, ${this.a.length} de ${MIN_RUNS} passadas`;
    if (step === 'mudar') return 'Lado A pronto. Mude um ajuste.';
    if (step === 'b') return `Comparação: lado B, ${this.b.length} de ${MIN_RUNS} passadas`;
    return 'Comparação pronta. Abra Comparar.';
  }
  /** Melhor par para o replay: a passada mais nova de cada lado. */
  get pair(): { main: Run; ghost: Run } | null {
    const main = this.b.at(-1);
    const ghost = this.a.at(-1);
    return main && ghost ? { main, ghost } : null;
  }
}
