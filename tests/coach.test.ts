import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, BASE_SETUP, type CoachMessage, type SetupParams } from '../src/contracts';
import { coach, CoachSession, withGoal } from '../src/coach';
import { Recorder } from '../src/modes';
import { CircleDemo } from '../src/modes/lessons/circle';
import { PATIO } from '../src/world/patio';
import { initPhysics } from './helpers/drive';
import { MISTAKES } from './helpers/mistakes';
import { drive, script } from './helpers/record';
import { synthetic } from './helpers/tape';

beforeAll(initPhysics);

/** Efeito medido pequeno demais (docs/PHYSICS_SPEC.md, 9.1): nunca vira solução de um erro. */
const WEAK = ['casterDeg', 'toeFrontDeg', 'toeRearDeg', 'camberRearDeg', 'pressureFront', 'pressureRear'];

/** O que toda mensagem precisa ter. */
function wellFormed(list: CoachMessage[], end: number): void {
  expect(list.length).toBeGreaterThan(0);
  if (list.some((m) => m.rule === 'sem-causa')) expect(list).toHaveLength(1);
  for (const m of list) {
    expect(m.time).toBeGreaterThanOrEqual(0);
    expect(m.time).toBeLessThanOrEqual(end + 0.01);
    expect(m.title && m.text).toBeTruthy();
    expect(m.text).not.toMatch(/NaN|undefined|Infinity|\d\.\d/);
    expect(m.evidence.length).toBeGreaterThan(0);
    for (const e of m.evidence) expect(e.value).toMatch(/\d/);
    if (m.suggestion) expect(WEAK).not.toContain(m.suggestion.param);
  }
}

describe('erros de causa conhecida, na física real', () => {
  const answers = new Map<string, string[]>();
  test.each(MISTAKES.map((m) => [m.rule, m] as const))('%s: acerta 18 de 20', (rule, mistake) => {
    const got: string[] = [];
    for (let i = 0; i < 20; i++) {
      const { driver, options } = mistake.run(i);
      const rig = drive(driver, options);
      const list = coach(rig.recorder, rig.setup);
      wellFormed(list, rig.car.time);
      got.push(list[0].rule);
      if (i === 0) console.log(`${rule}: ${list[0].text}`);
    }
    answers.set(rule, got);
    expect(got.filter((r) => r === rule).length).toBeGreaterThanOrEqual(18);
  });
  test('precisão de pelo menos 90% em cada regra', () => {
    expect(answers.size).toBe(MISTAKES.length);
    const all = [...answers].flatMap(([truth, got]) => got.map((said) => ({ truth, said })));
    for (const { rule } of MISTAKES) {
      const said = all.filter((x) => x.said === rule);
      expect(said.filter((x) => x.truth === rule).length / said.length, rule).toBeGreaterThanOrEqual(0.9);
    }
  });
});

test('menos de 5% de alarme falso em 50 execuções corretas', () => {
  let wrong = 0;
  for (let i = 0; i < 50; i++) {
    const rig = drive(new CircleDemo({ done: false }, 18 + (i % 3) * 2), {
      track: PATIO,
      spawn: { x: 35 + i * 0.25, z: -62 - (i % 4), heading: 0 },
    });
    const list = coach(rig.recorder, rig.setup);
    wellFormed(list, rig.car.time);
    if (!['R24', 'sem-causa'].includes(list[0].rule)) wrong++;
  }
  expect(wrong / 50).toBeLessThan(0.05);
});

describe('sem causa clara', () => {
  const only = (list: CoachMessage[]): CoachMessage => {
    expect(list).toHaveLength(1);
    expect(list[0].rule).toBe('sem-causa');
    expect(list[0].text).toMatch(/^Não consegui identificar a causa desta vez\. Vi que .+\. Tente de novo/);
    return list[0];
  };
  test('gravação vazia, curta ou de um carro parado', () => {
    expect(only(coach(new Recorder(1), BASE_SETUP)).text).toMatch(/curta/);
    const still = drive(
      script(6, () => ({})),
      {},
    );
    expect(only(coach(still.recorder, BASE_SETUP)).text).toMatch(/maior ângulo foi 0°/);
  });
  test('gravação com buraco no tempo ou número inválido', () => {
    expect(
      only(
        coach(
          synthetic(5, (t, f) => void (f.car.time = t < 2 ? t : t + 1)),
          BASE_SETUP,
        ),
      ).text,
    ).toMatch(/falhas/);
    expect(
      only(
        coach(
          synthetic(5, (_, f) => void (f.car.speed = NaN)),
          BASE_SETUP,
        ),
      ).text,
    ).toMatch(/falhas/);
  });
});

/** Drift à esquerda que cresce até rodar. O resto do quadro fica por conta de cada teste. */
const spinAt = (t: number): number => (t < 1 ? 0 : Math.min(130, (t - 1) * 60));

describe('não culpa o jogador pelo que a ajuda fez', () => {
  test('acelerador cortado pela ajuda não vira "acelerador demais"', () => {
    const run = (cut: number): CoachMessage[] =>
      coach(
        synthetic(4, (t, f) => {
          f.car.driftAngle = (spinAt(t) * Math.PI) / 180;
          f.raw.throttle = 1;
          f.car.input.throttle = 1 - cut;
          f.assist.throttleCut = cut;
        }),
        BASE_SETUP,
      );
    expect(run(0)[0].rule).toBe('R1');
    const [m] = run(0.6);
    expect(m.rule).toBe('sem-causa');
    expect(m.text).toMatch(/ajuda cortando 60% do acelerador/);
  });
  test('com a ajuda no volante, atraso no contraesterço não é do jogador', () => {
    const run = (help: number): string =>
      coach(
        synthetic(4, (t, f) => {
          f.car.driftAngle = (spinAt(t) * Math.PI) / 180;
          f.raw.throttle = f.car.input.throttle = 0.6;
          f.raw.steer = t < 2.2 ? 1 : 0;
          f.assist.steer = help;
        }),
        BASE_SETUP,
      )[0].rule;
    expect(run(0)).toBe('R2');
    expect(run(0.3)).toBe('sem-causa');
  });
  test('rodar por causa de uma batida não vira erro de condução', () => {
    const [m] = coach(
      synthetic(4, (t, f) => {
        f.car.driftAngle = (spinAt(t) * Math.PI) / 180;
        f.raw.throttle = f.car.input.throttle = 1;
        f.car.body.hits = t > 1.2 ? 1 : 0;
      }),
      BASE_SETUP,
    );
    expect(m.text).toMatch(/batida/);
    expect(m.rule).toBe('sem-causa');
  });
});

describe('regras de ajuste e de troca, em gravações sintéticas', () => {
  const setup = (p: Partial<SetupParams>): SetupParams => ({ ...BASE_SETUP, ...p });
  const find = (list: CoachMessage[], rule: string): CoachMessage | undefined =>
    list.find((m) => m.rule === rule);
  test('R3: corrigiu a tempo e o volante chegou ao batente', () => {
    const list = coach(
      synthetic(4, (t, f) => {
        f.car.driftAngle = (spinAt(t) * Math.PI) / 180;
        f.raw.throttle = f.car.input.throttle = 0.6;
        f.raw.steer = t < 1.4 ? 1 : -1;
        f.car.input.steer = t < 1.4 ? 0.5 : -1;
      }),
      BASE_SETUP,
    );
    expect(list[0]).toMatchObject({
      rule: 'R3',
      suggestion: { param: 'steerLockDeg', direction: 'aumentar' },
    });
  });
  test('R18: troca lenta sem acelerar', () => {
    const list = coach(
      synthetic(8, (t, f) => {
        const a = t < 3 ? 30 : t > 7 ? -30 : 30 - (t - 3) * 15;
        f.car.driftAngle = (a * Math.PI) / 180;
        f.raw.throttle = f.car.input.throttle = t > 3 && t < 5 ? 0 : 0.7;
        f.raw.steer = t > 3 && t < 4 ? -1 : 0;
      }),
      BASE_SETUP,
    );
    expect(list[0].rule).toBe('R18');
  });
  test('R13: frente rígida demais, só depois de três vezes e só com esse ajuste', () => {
    const run = (times: number, p: Partial<SetupParams>): CoachMessage | undefined =>
      find(
        coach(
          synthetic(12, (t, f) => {
            const on = t % 3 < 1.2 && t < times * 3;
            f.car.speed = f.car.forwardSpeed = 11;
            f.raw.steer = on ? 1 : 0;
            f.raw.throttle = f.car.input.throttle = on ? 0.8 : 0;
            f.car.wheels.forEach((w, i) => (w.peakUse = i < 2 ? 1.2 : 0.6));
          }),
          setup(p),
        ),
        'R13',
      );
    const stiff = { arbFront: 800, arbRear: 0 };
    expect(run(3, stiff)?.suggestion).toEqual({ param: 'arbFront', direction: 'diminuir' });
    expect(run(3, { springFront: 110, springRear: 35 })?.suggestion?.param).toBe('springFront');
    expect(run(2, stiff)).toBeUndefined();
    expect(run(3, {})).toBeUndefined();
  });
  test('R20: ângulo bom, linha abrindo', () => {
    const list = coach(
      synthetic(8, (t, f) => {
        const course = 12 * Math.log(1 + t / 12) * 1.2;
        f.car.driftAngle = ((t < 0.5 ? 0 : 30) * Math.PI) / 180;
        f.car.velocity.x = Math.sin(course) * 13;
        f.car.velocity.z = Math.cos(course) * 13;
        f.raw.throttle = f.car.input.throttle = 0.9;
      }),
      BASE_SETUP,
    );
    expect(list[0].rule).toBe('R20');
  });
  test('R21: suspensão no fim do curso, que depende da altura do carro', () => {
    const run = (rideHeightMm: number): string =>
      coach(
        synthetic(4, (t, f) => {
          f.car.driftAngle = (spinAt(t) * Math.PI) / 180;
          f.raw.throttle = f.car.input.throttle = 0.5;
          f.car.wheels[1].travel = 0.06;
        }),
        setup({ rideHeightMm }),
      )[0].rule;
    expect(run(100)).toBe('R21');
    expect(run(120)).toBe('sem-causa');
  });
  test('R22: diferencial aberto, na física real', () => {
    const rig = drive(
      script(4, () => ({ steer: 1, throttle: 0.8 })),
      { setup: { diff: 'open' }, assist: ASSIST_PRESETS.simulacao, speed: 6 },
    );
    expect(find(coach(rig.recorder, rig.setup), 'R22')?.suggestion?.param).toBe('diff');
    expect(find(coach(rig.recorder, BASE_SETUP), 'R22')).toBeUndefined();
  });
});

describe('uma mensagem por tentativa', () => {
  const msg = (rule: string, suggestion?: CoachMessage['suggestion']): CoachMessage => ({
    rule,
    time: 1,
    title: rule,
    text: rule,
    evidence: [{ label: 'x', value: '1' }],
    ...(suggestion ? { suggestion } : {}),
  });
  test('rodada fala na hora; o resto espera aparecer em 2 de 3 tentativas', () => {
    const s = new CoachSession();
    expect(s.add([msg('R10')], BASE_SETUP).rule).toBe('sem-causa');
    expect(s.add([msg('R24')], BASE_SETUP).rule).toBe('R24');
    expect(s.add([msg('R10')], BASE_SETUP).rule).toBe('R10');
    expect(s.add([msg('R1'), msg('R10')], BASE_SETUP).rule).toBe('R1');
  });
  test('técnica antes de ajuste: a sugestão só vem depois de 2 tentativas limpas', () => {
    const s = new CoachSession();
    const lock = msg('R3', { param: 'steerLockDeg', direction: 'aumentar' });
    s.add([msg('R14')], BASE_SETUP);
    expect(s.add([lock], BASE_SETUP).suggestion).toBeUndefined();
    expect(s.add([lock], BASE_SETUP).suggestion).toBeDefined();
  });
  test('mudar dois ajustes de uma vez impede a conclusão (R23)', () => {
    const s = new CoachSession();
    s.add([msg('R10')], BASE_SETUP);
    const m = s.add([msg('R10')], { ...BASE_SETUP, powerCv: 300, massKg: 1100 });
    expect(m.rule).toBe('R23');
    expect(m.text).toMatch(/2 ajustes/);
  });
});

describe('sem causa, o treinador dá uma meta (PJ-05)', () => {
  const sliding = (angle: (t: number) => number) =>
    synthetic(8, (t, f) => void (f.car.driftAngle = (angle(t) * Math.PI) / 180));
  const message = (rule: string): CoachMessage => ({ rule, time: 0, title: 't', text: 'x', evidence: [] });

  test('sem dados: diz o que tentar, sem inventar conquista', () => {
    const goal = withGoal(
      message('sem-causa'),
      synthetic(1, () => {}),
    ).goal!;
    expect(goal.done).toBeUndefined();
    expect(goal.next).toMatch(/2 segundos/);
  });
  test('válida sem diagnóstico: separa a maior sequência do tempo total', () => {
    // 3 s na faixa, 1 s reto, 2 s na faixa
    const log = sliding((t) => (t < 3 || (t >= 4 && t < 6) ? 30 : 0));
    const goal = withGoal(message('sem-causa'), log).goal!;
    expect(goal.done).toMatch(/3,0 s seguidos.*5,0 s na faixa/);
    expect(goal.next).toMatch(/4 s seguidos/);
  });
  test('erro confirmado: fica só a explicação do erro', () => {
    const m = message('R1');
    expect(
      withGoal(
        m,
        sliding(() => 30),
      ),
    ).toBe(m);
  });
});
