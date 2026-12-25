import { beforeAll, describe, expect, test } from 'vitest';
import { ASSIST_PRESETS, radToDeg, type CoachMessage } from '../src/contracts';
import { coach } from '../src/coach';
import { initPhysics } from './helpers/drive';
import { drive, script } from './helpers/record';
import { random, runUnseen, steady, UNSEEN } from './helpers/unseen';

beforeAll(initPhysics);
const { simulacao, intermediario } = ASSIST_PRESETS;

/**
 * Conjunto separado: outros roteiros, velocidades, lados, ajustes e reações, sorteados. As regras foram
 * corrigidas olhando as sementes 1 a 3; a 4 só foi rodada depois, com as regras prontas.
 */
const SEED = 4;
const PER_RULE = 10;

describe('treinador em execuções que não serviram para calibrar', () => {
  const said: { truth: string; rule: string }[] = [];
  test.each(UNSEEN.map((u) => [u.rule, u] as const))('%s', (rule, u) => {
    const r = random(SEED * 1000 + Number(rule.slice(1)));
    let n = 0;
    for (let i = 0; i < 80 && n < PER_RULE; i++) {
      const { rig, happened } = runUnseen(u, r);
      if (!happened) continue;
      n++;
      said.push({ truth: rule, rule: coach(rig.recorder, rig.setup)[0].rule });
    }
    expect(n).toBeGreaterThan(0);
  });
  test('quando fala, acerta a causa em pelo menos 95% das vezes', () => {
    const spoke = said.filter((x) => x.rule !== 'sem-causa');
    const right = spoke.filter((x) => x.rule === x.truth);
    console.log(
      `conjunto separado: ${right.length} certas de ${spoke.length} ditas, em ${said.length} execuções`,
    );
    expect(right.length / spoke.length).toBeGreaterThanOrEqual(0.95);
    expect(right.length / said.length).toBeGreaterThanOrEqual(0.8);
    // R8 e R9 se confundem com motor fraco, e R9 com vaivém: são os pontos fracos conhecidos
    for (const { rule } of UNSEEN) {
      if (rule === 'R8' || rule === 'R9') continue;
      const own = spoke.filter((x) => x.rule === rule);
      if (own.length > 0)
        expect(own.filter((x) => x.truth === rule).length / own.length, rule).toBeGreaterThanOrEqual(0.9);
    }
  });
  test.each([
    ['seco', false],
    ['molhado', true],
  ])('alarme falso abaixo de cinco por cento em 50 drifts bons no %s', (_name, wet) => {
    const r = random(SEED + (wet ? 500 : 0));
    let n = 0;
    let wrong = 0;
    for (let i = 0; i < 100 && n < 50; i++) {
      const { driver, options } = steady(r, wet);
      let held = 0;
      let max = 0;
      const rig = drive(driver, options, ({ car }) => {
        const a = Math.abs(radToDeg(car.driftAngle));
        max = Math.max(max, a);
        if (a >= 18 && a <= 48) held++;
      });
      if (max > 70 || held < 60 * 5) continue;
      n++;
      if (!['R24', 'sem-causa'].includes(coach(rig.recorder, rig.setup)[0].rule)) wrong++;
    }
    expect(n).toBe(50);
    expect(wrong / n).toBeLessThan(0.05);
  });
});

describe('R5, R9 e R14, cada uma com um caso parecido que não é ela', () => {
  const first = (rig: ReturnType<typeof drive>): CoachMessage => coach(rig.recorder, rig.setup)[0];

  test.each([
    [1, 17],
    [1, 19],
    [-1, 17],
    [-1, 19],
  ])('R5: contraesterço preso joga o carro para o outro lado (lado %i, %i m/s)', (side, speed) => {
    /** `after`: tecla depois que o carro passa reto pelo meio. */
    const run = (after: number): CoachMessage => {
      let correcting = false;
      let crossed = false;
      return first(
        drive(
          script(5, (t, car) => {
            const a = radToDeg(car.driftAngle) * side;
            if (a > 35) correcting = true;
            if (correcting && a < 2) crossed = true;
            if (crossed) return { steer: after * -side, throttle: 0.3 };
            if (correcting) return { steer: -side, throttle: 0.3 };
            return t < 0.45 ? { steer: side, handbrake: 1 } : { steer: side, throttle: 1 };
          }),
          { assist: simulacao, speed, gear: 2 },
        ),
      );
    };
    expect(run(0).rule).toBe('R5');
    // Continuou apertando para o lado novo: foi troca pedida
    expect(run(1).rule).not.toBe('R5');
  });

  test.each([
    [140, 15],
    [140, 18],
    [140, 21],
    [180, 15],
    [180, 18],
    [180, 21],
  ])('R9: motor de %i cv não sustenta o drift no composto macio, a %i m/s', (powerCv, speed) => {
    const run = (lift: boolean): CoachMessage =>
      first(
        drive(
          script(7, (t, car) => ({
            steer: radToDeg(car.driftAngle) > 30 ? 0 : 1,
            ...(t < 0.6 ? { handbrake: 1 } : { throttle: lift ? 0 : 1 }),
          })),
          { assist: simulacao, setup: { powerCv, compoundRear: 3 }, speed, gear: 2 },
        ),
      );
    const m = run(false);
    expect(m.rule).toBe('R9');
    expect(m.text).toMatch(/motor não sustentou/);
    // Sem acelerar, a culpa não é do motor
    expect(run(true).rule).not.toBe('R9');
  });

  test('R8: no molhado não sugere trocar o composto, que ali aumentaria a aderência', () => {
    // Carro pesado e fraco: dentro das faixas do Laboratório, é um caso em que a R8 fala no molhado
    const run = (weather: 'seco' | 'molhado'): CoachMessage =>
      first(
        drive(
          script(5, (t) => ({ steer: t > 0.4 && t < 3.2 ? 1 : 0, throttle: 1 })),
          {
            assist: intermediario,
            setup: { powerCv: 150, massKg: 1600, frontWeight: 0.45, compoundFront: 1 },
            speed: 8,
            gear: 2,
            weather,
          },
        ),
      );
    expect(run('seco')).toMatchObject({
      rule: 'R8',
      suggestion: { param: 'compoundRear', direction: 'diminuir' },
    });
    const wet = run('molhado');
    expect(wet.rule).toBe('R8');
    expect(wet.suggestion).toBeUndefined();
  });

  test.each([
    [0.45, 0.35],
    [0.4, 0.4],
    [0.35, 0.35],
    [0.3, 0.3],
  ])('R14: vaivém de %f s para dentro e %f s para fora', (into, back) => {
    const run = (sway: boolean): CoachMessage =>
      first(
        drive(
          script(7, (t, car) => {
            if (t < 0.45) return { steer: 1, handbrake: 1 };
            if (t < 1.4) return { steer: 1, throttle: 1 };
            if (!sway) return { steer: radToDeg(car.driftAngle) > 34 ? 0 : 1, throttle: 0.9 };
            return { steer: (t - 1.4) % (into + back) < back ? -1 : 1, throttle: 0.9 };
          }),
          { assist: intermediario, speed: 15, gear: 2 },
        ),
      );
    const m = run(true);
    expect(m.rule).toBe('R14');
    expect(m.evidence.find((e) => e.label.startsWith('Toques'))).toBeDefined();
    expect(run(false).rule).not.toBe('R14');
  });
});
