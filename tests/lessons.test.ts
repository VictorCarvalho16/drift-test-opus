import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, BASE_SETUP, radToDeg, type DemoDriver, type SetupParams } from '../src/contracts';
import { createFrame, createMode, listLessons, RouteLine, type SchoolMode } from '../src/modes';
import { CircleDemo, RING } from '../src/modes/lessons/circle';
import { EIGHT } from '../src/modes/lessons/eight';
import { DriftMeter } from '../src/modes/drift';
import { StartsDemo, StartsCheck } from '../src/modes/lessons/starts';
import { BAD_SETUP, QUESTIONS } from '../src/modes/lessons/lab';
import { SETUP_PRESETS } from '../src/sim';
import { PATIO } from '../src/world/patio';
import { Ghost, LOOP, type GhostPlan } from './helpers/circuit';
import { initPhysics } from './helpers/drive';
import { inGear, throttleToSlide } from './helpers/maneuvers';
import { drive, Rig, script } from './helpers/record';
import { lessonKeys } from '../src/ui/modes';
import { DEFAULT_BINDINGS, keyLabel, type Action } from '../src/input/bindings';
import { attend } from './helpers/school';

beforeAll(initPhysics);
const context = () => ({
  setup: { ...BASE_SETUP },
  assists: ASSIST_PRESETS.iniciante,
  weather: 'seco' as const,
});

describe('conteúdo', () => {
  const defs = listLessons(PATIO, LOOP);
  test('os passos mostram a tecla atual do freio de mão e mantêm o texto de toque', () => {
    const rows = (Object.keys(DEFAULT_BINDINGS) as Action[]).map((id) => ({
      id,
      name: id,
      keys: DEFAULT_BINDINGS[id].map((code) => ({ fixed: false, label: keyLabel(code) })),
    }));
    const steps = defs.flatMap((d) => d.steps);
    const step = steps.find((s) => s.keys.includes('{handbrake}'))!;
    expect(lessonKeys(step.keys, rows)).toContain('Espaço');
    rows.find((k) => k.id === 'handbrake')!.keys[0].label = 'V';
    expect(lessonKeys(step.keys, rows)).toMatch(/\bV\b/);
    rows.find((k) => k.id === 'clutch')!.keys[0].label = 'J';
    const kick = defs[5].steps.find((s) => s.keys.includes('{clutch}'))!;
    expect(lessonKeys(kick.keys, rows)).toContain('(J)');
    expect(kick.touch).toContain('Embreagem');
    for (const s of steps) {
      expect(lessonKeys(s.keys, rows)).not.toMatch(/sem tecla|[{}]/);
      expect(s.touch).not.toContain('{');
    }
  });
  test('são nove, com passos para teclado e para toque', () => {
    expect(defs.map((d) => d.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const d of defs) {
      expect(d.steps.length).toBeGreaterThanOrEqual(2);
      expect(d.goal && d.criterion).toBeTruthy();
      for (const s of d.steps) {
        expect(s.keys && s.touch).toBeTruthy();
        expect(s.touch).not.toMatch(/\b[Tt]ecla|\([A-Z]\)|\b[WSDC]\b/);
      }
      expect(d.trackId).toBe(d.number === 7 ? LOOP.id : PATIO.id);
    }
    expect(listLessons(PATIO, null).map((d) => d.number)).toEqual([1, 2, 3, 4, 5, 6, 8, 9]);
    expect(() => createMode('escola', { track: PATIO, context, lesson: 7 })).toThrow(/circuito/);
    expect(() => createMode('escola', { track: PATIO, context, lesson: 10 })).toThrow(RangeError);
  });
  test('as medidas repetidas aqui são as do pátio de verdade', () => {
    expect(PATIO.circles).toContainEqual(expect.objectContaining(RING));
    // Cada centro do oito é um grupo de cones em volta do ponto
    for (const c of EIGHT) {
      const group = PATIO.cones.filter((k) => Math.hypot(k.x - c.x, k.z - c.z) < 2);
      expect(group.length).toBeGreaterThan(2);
      expect(group.reduce((sum, k) => sum + k.x, 0) / group.length).toBeCloseTo(c.x);
      expect(group.reduce((sum, k) => sum + k.z, 0) / group.length).toBeCloseTo(c.z);
    }
  });
  test('a lição 8 usa o preset Mal ajustado', () => {
    const bad = SETUP_PRESETS.find((p) => p.id === 'mal-ajustado')!;
    expect({ ...BASE_SETUP, ...BAD_SETUP }).toEqual(bad.params);
    expect(defs[7].setup).toBe(BAD_SETUP);
  });
});

describe('a demonstração cumpre o próprio critério na física real', () => {
  test.each([
    [1, false, 40],
    [2, false, 40],
    [3, false, 60],
    [4, false, 60],
    [5, false, 90],
    [6, false, 150],
    [6, true, 150],
    [9, false, 120],
  ])('lição %i (toque: %s)', (lesson, touch, limit) => {
    const { mode, seconds } = attend(lesson, limit, { touch });
    const { progress, feedback, phase } = mode.view.lesson;
    console.log(`lição ${lesson}${touch ? ' no toque' : ''}: ${seconds.toFixed(1)} s. ${feedback}`);
    expect(progress).toBe(1);
    // Ver a demonstração não conclui a lição: a vez agora é do jogador
    expect(phase).toBe('demonstracao');
    mode.practice();
    expect(mode.demo).toBeNull();
    expect(mode.view.lesson).toMatchObject({ phase: 'pratica', progress: 0 });
  });
  test.each([2, 3, 4, 5, 6, 9])('lição %i: acerta de primeira e não derruba cone', (lesson) => {
    const said = new Set<string>();
    let hits = 0;
    const { mode, seconds } = attend(lesson, 60, {
      each: (car, m) => {
        said.add(m.view.lesson.feedback);
        hits = car.body.hits;
      },
    });
    expect(mode.view.lesson.progress).toBe(1);
    expect(seconds).toBeLessThan(50);
    expect(hits).toBe(0);
    for (const s of said)
      expect(s).not.toMatch(
        /acabou|rodou|faltou|parou|durou|caiu para|saiu de lado|só abriu|Isso foi|demorou|não soltou/,
      );
  });
  test('a do oito contorna os dois cones, um de cada lado do drift', () => {
    const around: { near: number; far: number }[] = [];
    let side = 0;
    let flat = 0;
    attend(5, 90, {
      each: ({ driftAngle, position }) => {
        const a = radToDeg(driftAngle);
        if (Math.abs(a) > 15 && Math.sign(a) !== side) {
          side = Math.sign(a);
          around.push({ near: Infinity, far: 0 });
        }
        if (side === 0) return;
        // Drift para a direita no primeiro cone, para a esquerda no segundo
        const cone = EIGHT[side < 0 ? 0 : 1];
        // Metade de fora do oito: longe do cruzamento
        if ((position.z - cone.z) * -side > 0) return;
        if (Math.abs(a) < 15) flat++;
        const r = Math.hypot(position.x - cone.x, position.z - cone.z);
        const last = around[around.length - 1];
        last.near = Math.min(last.near, r);
        last.far = Math.max(last.far, r);
      },
    });
    expect(around.length).toBeGreaterThanOrEqual(4);
    console.log(
      around.map((r) => `${r.near.toFixed(1)} a ${r.far.toFixed(1)} m`).join('; '),
      `sem drift: ${(flat / 60).toFixed(1)} s`,
    );
    expect(flat / 60).toBeLessThan(1);
    for (const r of around.slice(0, 4)) {
      expect(r.near).toBeGreaterThan(10);
      expect(r.far).toBeLessThan(22);
    }
  });
  test('o critério inteiro da lição 6, três de cada, também se cumpre dirigindo', () => {
    const { mode } = attend(6, 150, {
      driver: (m) => new StartsDemo(m['lesson'].check as StartsCheck),
    });
    expect(mode.view.lesson).toMatchObject({ phase: 'concluida', progress: 1 });
  });
  test.each([false, true])('a demonstração do clutch kick usa a embreagem (toque %s)', (touch) => {
    const mode = createMode('escola', { track: PATIO, context, lesson: 6, touch });
    const rig = new Rig({ track: PATIO, spawn: mode.view.lesson.def.spawn });
    const cues = new Set<string>();
    let press = 0;
    for (let i = 0; i < 60 * 60 && rig.tick(mode.demo!); i++) {
      mode.step(rig.frame);
      cues.add(mode.view.lesson.feedback);
      if (rig.raw.clutch) {
        press++;
        expect(rig.raw.handbrake).toBe(0);
        expect(rig.raw.throttle).toBe(1);
      }
    }
    rig.dispose();
    expect(press).toBeGreaterThan(0);
    expect(press).toBeLessThanOrEqual(30);
    expect([...cues].join(' ')).toMatch(/Pressione a embreagem.*Solte a embreagem agora/);
    expect(mode.view.lesson.feedback).toMatch(/Clutch kick com a embreagem.*torque/);
  });
  test('o mesmo critério conclui a lição quando é o jogador que dirige', () => {
    // Joga a lição 3 com o piloto no lugar do jogador
    const { mode } = attend(3, 60, { driver: new CircleDemo({ done: false }, 60) });
    expect(mode.view.lesson).toMatchObject({ phase: 'concluida', progress: 1 });
  });
});

describe('não conclui sem fazer o que a lição pede', () => {
  const still = (): DemoDriver => script(60, () => ({}));
  const straight = (): DemoDriver =>
    script(60, (_, car) => ({ throttle: car.speed < 12 && car.position.z < 40 ? 0.5 : 0, brake: 0 }));
  const spinning = (): DemoDriver => script(60, () => ({ steer: 1, throttle: 1 }));
  const { iniciante, simulacao } = ASSIST_PRESETS;
  test.each([1, 2, 3, 4, 5, 6, 9])('lição %i: parado e em linha reta', (lesson) => {
    for (const driver of [still(), straight()]) {
      const { mode } = attend(lesson, 25, { driver });
      expect(mode.view.lesson.phase).toBe('pratica');
      expect(mode.view.lesson.progress).toBeLessThan(0.5);
    }
  });
  // A lição 2 pede justamente zerinhos
  test.each([1, 3, 4, 5, 6, 9])('lição %i: girando no lugar', (lesson) => {
    for (const assist of [iniciante, simulacao]) {
      const { mode } = attend(lesson, 25, { driver: spinning(), assist });
      expect(mode.view.lesson.phase).toBe('pratica');
      expect(mode.view.lesson.progress).toBeLessThan(0.7);
    }
  });
});

describe('lição 7, em um circuito sintético', () => {
  const line = new RouteLine(LOOP.route!);
  const corners = LOOP.corners!.slice(1, 4);
  const sideAt = (s: number): number => {
    const c = corners.find((x) => s < x.to + 8) ?? corners[2];
    return c.side === 'esquerda' ? 1 : -1;
  };
  function run(plan: GhostPlan, from?: number): SchoolMode {
    const mode = createMode('escola', { track: LOOP, context, lesson: 7 });
    const { spawn } = mode.view.lesson.def;
    line.locate(spawn.x, spawn.z);
    const ghost = new Ghost(line, from ?? line.s);
    mode.reset();
    for (let i = 0; i < 60 * 25; i++) mode.step(ghost.step(plan));
    return mode;
  }
  const linked: GhostPlan = { speed: 13, angle: (s) => 30 * sideAt(s), offset: (s) => 3 * sideAt(s) };

  test('diz quais das cinco marcas da primeira curva foram cumpridas (PJ-12)', () => {
    const { feedback } = run(linked).view.lesson;
    expect(feedback).toMatch(
      /Marcas em Curva 2: 1 entrada ✓, 2 por fora ✗, 3 por dentro ✓, 4 troca de lado ✓/,
    );
  });
  test('usa as curvas alternadas e larga 70 m antes', () => {
    const { def, phase } = createMode('escola', { track: LOOP, context, lesson: 7 }).view.lesson;
    expect(phase).toBe('pratica');
    expect(def.goal).toMatch(/3 curvas/);
    line.locate(def.spawn.x, def.spawn.z);
    expect(line.s).toBeCloseTo(110, 0);
  });
  test('ligar as curvas pela faixa de dentro conclui', () => {
    expect(run(linked).view.lesson).toMatchObject({ phase: 'concluida', progress: 1 });
  });
  test.each<[string, GhostPlan, RegExp]>([
    ['parado', { speed: 0 }, /Embale/],
    ['reto', { speed: 13 }, /0% das curvas em drift/],
    ['fora da faixa de dentro', { ...linked, offset: () => 0 }, /0 de 3 faixas/],
    ['drift só nas duas primeiras', { ...linked, angle: (s) => (s < 270 ? 30 * sideAt(s) : 0) }, /Curva 4/],
    ['uma rodada', { ...linked, angle: (s) => (s > 215 && s < 222 ? 130 : 30 * sideAt(s)) }, /rodou/],
    ['de ré', { ...linked, speed: -13 }, /Embale|saiu do trecho/],
  ])('%s não conclui', (_name, plan, feedback) => {
    const { lesson } = run(plan).view;
    expect(lesson.phase).toBe('pratica');
    expect(lesson.feedback).toMatch(feedback);
  });
});

describe('lição 8', () => {
  test('cada pergunta descreve o que a simulação faz', () => {
    const [grip, power, diff, bar, final] = QUESTIONS;
    expect(throttleToSlide({ p: grip.change })).toBeGreaterThan(throttleToSlide());
    expect(throttleToSlide({ p: power.change })).toBeLessThan(throttleToSlide() - 0.1);
    expect(throttleToSlide({ p: bar.change })).toBeLessThan(throttleToSlide() - 0.03);
    const inside = (setup: Partial<SetupParams>): number => {
      let apart = 0;
      drive(
        script(2, () => ({ steer: 1, throttle: 1 })),
        { setup, assist: ASSIST_PRESETS.simulacao, speed: 5 },
        // Curva à esquerda: a roda de dentro é a traseira esquerda (2)
        ({ car }) => (apart = Math.max(apart, car.wheels[2].omega - car.wheels[3].omega)),
      );
      return apart;
    };
    expect(inside(diff.change)).toBeGreaterThan(10 + inside({}));
    expect(inGear({ p: final.change }, 2, 45).force).toBeGreaterThan(inGear({}, 2, 45).force * 1.1);
    expect(QUESTIONS.map((q) => q.right)).toEqual([0, 1, 2, 1, 0]);
  });

  test('a explicação do diferencial aberto bate com a força medida em cada roda', () => {
    let n = 0;
    const sum = [0, 0, 0, 0];
    drive(
      script(4, () => ({ steer: 1, throttle: 0.8 })),
      { setup: { diff: 'open' }, assist: ASSIST_PRESETS.simulacao, speed: 6 },
      ({ car }) => {
        const [, , inner, outer] = car.wheels;
        if (car.time < 1.5) return;
        n++;
        [inner.fx, outer.fx, inner.load, outer.load].forEach((v, i) => (sum[i] += v));
      },
    );
    const [fin, fout, lin, lout] = sum.map((v) => v / n);
    console.log(
      `diferencial aberto: ${[fin, fout].map(Math.round)} N de força, ${[lin, lout].map(Math.round)} N de carga`,
    );
    // Cargas muito diferentes, força quase igual
    expect(lout).toBeGreaterThan(lin * 1.5);
    expect(Math.abs(fout - fin)).toBeLessThan(0.15 * fout);
    expect(QUESTIONS[2].why).toMatch(/igual/);
    expect(QUESTIONS[2].why).not.toMatch(/manda a força/);
  });

  function lab() {
    const now = { ...context(), setup: { ...BASE_SETUP, ...BAD_SETUP } };
    const mode = createMode('escola', { track: PATIO, context: () => now, lesson: 8 });
    // A lição abre na demonstração do sintoma; as perguntas são respondidas na vez do jogador
    mode.practice();
    /** Uma medida de 30 s com o piloto do círculo, na física real. */
    const measure = (change: Partial<SetupParams>): string => {
      now.setup = { ...BASE_SETUP, ...BAD_SETUP, ...change };
      mode.reset();
      drive(
        new CircleDemo({ done: false }, 60),
        { track: PATIO, setup: now.setup, spawn: mode.view.lesson.def.spawn },
        (rig) => {
          mode.step(rig.frame);
          return (
            !/^(Medido|Foi|Consertado|Já|Este)/.test(mode.view.lesson.feedback) ||
            rig.recorder.length < 60 * 25
          );
        },
      );
      return mode.view.lesson.feedback;
    };
    return { mode, measure, now };
  }
  const pass = (mode: SchoolMode): void => QUESTIONS.forEach((q) => mode.answer(q.right));

  test('errar duas previsões recomeça as perguntas', () => {
    const { mode } = lab();
    expect(mode.quiz).toMatchObject({ index: 0, total: 5 });
    QUESTIONS.forEach((q, i) => expect(mode.answer(i < 2 ? (q.right + 1) % 3 : q.right)).toBe(i >= 2));
    expect(mode.quiz).toMatchObject({ index: 0, right: 0 });
    expect(mode.view.lesson.feedback).toMatch(/3 de 5/);
    pass(mode);
    expect(mode.quiz!.question).toBeNull();
  });
  test.each<[string, Partial<SetupParams>]>([
    ['barras 0/800', { arbFront: 0, arbRear: 800 }],
    ['só a barra traseira', { arbRear: 800 }],
    ['molas invertidas', { springFront: 35, springRear: 110 }],
  ])('conserto com %s', (_name, fix) => {
    const { mode, measure } = lab();
    pass(mode);
    expect(measure({})).toMatch(/^Medido/);
    const said = measure(fix);
    console.log(said);
    expect(mode.view.lesson.phase).toBe('concluida');
    expect(said).toMatch(/^Consertado/);
    if (Object.keys(fix).length > 1) expect(said).toMatch(/mais de um de uma vez/);
  });
  const { springFront, springRear, arbFront, arbRear } = BASE_SETUP;
  const balanced = { springFront, springRear, arbFront, arbRear };
  test('sem medir o carro da lição, nenhum outro carro vira base nem conserto', () => {
    const { mode, measure } = lab();
    pass(mode);
    for (const change of [balanced, { ...balanced, finalDrive: 4.6, powerCv: 380 }]) {
      const said = measure(change);
      expect(said).not.toMatch(/rígida|Consertado|Medido/);
      expect(said).toMatch(/não é o carro da lição.*Recomeçar do zero/);
      expect(mode.view.lesson.phase).toBe('pratica');
    }
    // Com o carro certo, mede e segue normalmente
    expect(measure({})).toMatch(/^Medido.*rígida/);
  });
  test('trocar as ajudas ou passar do limite de mudanças pede o carro da lição de novo', () => {
    const helps = lab();
    pass(helps.mode);
    helps.measure({});
    helps.now.assists = { ...ASSIST_PRESETS.intermediario };
    expect(helps.measure(balanced)).toMatch(/não é o carro da lição/);
    expect(helps.mode.view.lesson.phase).toBe('pratica');

    const many = lab();
    pass(many.mode);
    many.measure({});
    expect(
      many.measure({ powerCv: 200, brakeBias: 0.6, massKg: 1300, camberFrontDeg: -3, casterDeg: 7 }),
    ).toMatch(/limite é 4.*Recomeçar do zero/);
    expect(many.measure(balanced)).toMatch(/não é o carro da lição/);
    expect(many.mode.view.lesson.phase).toBe('pratica');
  });
  test('as perguntas só aparecem depois da demonstração, e recomeçar não as repete', () => {
    const mode = createMode('escola', { track: PATIO, context, lesson: 8 });
    expect(mode.view.lesson.phase).toBe('demonstracao');
    // Com pergunta aberta, a tela não deixa dirigir: a demonstração nunca rodaria
    expect(mode.quiz).toBeNull();
    mode.practice();
    expect(mode.quiz!.question).not.toBeNull();
    pass(mode);
    mode.practice();
    expect(mode.quiz!.question).toBeNull();
    expect(mode.view.lesson.progress).toBeCloseTo(0.3);
  });
  test('mudança que não resolve e medida repetida não concluem', () => {
    const { mode, measure } = lab();
    pass(mode);
    measure({});
    expect(measure({})).toMatch(/mesmo carro/);
    expect(measure({ powerCv: 200 })).toMatch(/ainda falta/);
    expect(mode.view.lesson.phase).toBe('pratica');
  });
});

describe('lição 6 · tentativas de clutch kick com telemetria controlada', () => {
  function attempt(action: 'clutch' | 'handbrake', frames: number, throttle = 1) {
    const check = new StartsCheck(['tranco']);
    const frame = createFrame();
    const drift = new DriftMeter();
    frame.car.speed = 18;
    frame.car.gear = 2;
    frame.raw.throttle = throttle;
    frame.raw.steer = 1;
    for (let i = 0; i < 40; i++) check.step(frame, drift);
    frame.raw[action] = 1;
    for (let i = 0; i < frames; i++) check.step(frame, drift);
    frame.raw[action] = 0;
    frame.car.wheelPower = 2000;
    drift.angle = drift.abs = 25;
    drift.drifting = true;
    drift.turned = 0.05;
    for (let i = 0; i < 40; i++) check.step(frame, drift);
    return check;
  }
  test('aceita o toque de meio segundo e distingue o freio de mão', () => {
    const kick = attempt('clutch', 30);
    const hand = attempt('handbrake', 12);
    expect(kick.done && hand.done).toBe(true);
    expect(kick.feedback).toMatch(/embreagem.*torque 2,0/);
    expect(hand.feedback).toMatch(/freio de mão.*torque 2,0/);
  });
  test('distingue toque longo e perda de acelerador sem conceder progresso', () => {
    expect(attempt('clutch', 31)).toMatchObject({
      progress: 0,
      feedback: expect.stringContaining('Solte a embreagem mais cedo'),
    });
    expect(attempt('clutch', 12, 0)).toMatchObject({
      progress: 0,
      feedback: expect.stringContaining('Mantenha o acelerador'),
    });
  });
});
