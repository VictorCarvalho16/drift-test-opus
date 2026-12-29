import { expect, test, type Page } from '@playwright/test';

/** Percursos completos da Fase 2. A condução usa `avancar`: a mesma física e as mesmas regras do laço, sem esperar. */
interface Car {
  time: number;
  speed: number;
  heading: number;
  driftAngle: number;
  boost: number;
  position: { x: number; z: number };
  velocity: { x: number; z: number };
}
interface Raw {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: number;
}
type Pilot = (car: Car, raw: Raw) => void;
interface Game {
  estado(): Car;
  ajuste(): { powerCv: number; turbo: number };
  lugar(): { mode: string; area: string; weather: string };
  modo(): { mode: string; lesson: { phase: string; progress: number; feedback: string } };
  comparacao(): {
    step: string;
    a: { count: number };
    b: { count: number };
    result: { ready: boolean } | null;
  };
  replay(): { time: number; ghost: boolean } | null;
  memoria(): Record<string, number>;
  avancar(seconds: number, pilot: Pilot): void;
  erros: string[];
  problemas: string[];
}
const game = <T>(page: Page, f: (g: Game) => T): Promise<T> =>
  page.evaluate(`(${f.toString()})(globalThis.__jogo)`);

async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('porto-jacui.v1')) return;
    const on = { driftSteer: true, spinControl: true, angleLimit: true, smoothing: true, abs: true };
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({
        assists: { ...on, autoGear: true },
        options: { quality: 'baixo', backend: 'webgl', volume: 0.6, calm: false, hudScale: 100 },
      }),
    );
  });
  await page.goto('/?w=320&h=180&sempausa');
  await expect(page.getByRole('heading', { name: 'Antes de começar' })).toBeVisible({ timeout: 60_000 });
  return problems;
}
const start = (page: Page): Promise<void> =>
  page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click();
const tab = (page: Page, name: string): Promise<void> => page.getByRole('tab', { name }).click();
const healthy = async (page: Page, problems: string[]): Promise<void> => {
  expect(problems).toEqual([]);
  expect(await game(page, (g) => [...g.erros, ...g.problemas])).toEqual([]);
};

/** Sai da largada, entra no círculo do pátio com freio de mão e gira em drift: toques de tecla 10 vezes por segundo. */
const circle = (page: Page, seconds: number): Promise<void> =>
  page.evaluate((time) => {
    const g = (globalThis as unknown as { __jogo: Game }).__jogo;
    const [x, z, radius] = [55, 12, 15];
    const deg = 180 / Math.PI;
    const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    const keys = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    let next = 0;
    let pull = 0;
    let angle = 0;
    let rested = 9;
    let drifting = false;
    g.avancar(time, (car, raw) => {
      if (car.time >= next) {
        next = car.time + 0.1;
        keys.throttle = keys.brake = keys.steer = keys.handbrake = 0;
        const now = car.driftAngle * deg;
        const guess = now + (now - angle) * 2.5;
        angle = now;
        const dx = car.position.x - x;
        const dz = car.position.z - z;
        const r = Math.hypot(dx, dz);
        if (!drifting && pull === 0) {
          const course = car.speed > 2 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
          const left = wrap(Math.atan2(-dx - radius, -dz) - course) * deg;
          keys.steer = Math.abs(left) > 3 ? Math.sign(left) : 0;
          keys.throttle = car.speed < 14 ? 1 : 0;
          if (dz > -6) pull = car.time;
        }
        if (drifting && now < 14 && car.speed > 10) [drifting, pull] = [false, car.time];
        if (!drifting && pull > 0) {
          keys.steer = 1;
          keys.handbrake = car.time - pull < 0.35 ? 1 : 0;
          keys.throttle = 1 - keys.handbrake;
          drifting = now > 21;
        } else if (drifting) {
          // Olha 1,4 s à frente: com menos que isso, a correção chega tarde e o drift morre
          const miss = r + ((car.velocity.x * dx + car.velocity.z * dz) / r) * 1.4 - radius;
          const want = Math.max(20, Math.min(43, 36 + miss));
          const more = guess < want - 3 || now < want - 10;
          const less = !more && guess > want + 6 && rested >= 2;
          rested = less ? 0 : rested + 1;
          keys.steer = more ? 1 : less ? -1 : 0;
          keys.throttle = guess < want + 15 && !(car.speed > 12 - miss * 0.2 && now > 16) ? 1 : 0;
        }
      }
      Object.assign(raw, keys);
    });
  }, seconds);

/** Tenta de novo desde a largada, como um jogador, até o lado ter `want` passadas. */
async function record(page: Page, side: 'a' | 'b', want: number, seconds: number): Promise<void> {
  for (let i = 0; i < 8; i++) {
    if ((await game(page, (g) => g.comparacao()))[side].count >= want) return;
    await page.keyboard.press('r');
    await page.waitForFunction(() => (globalThis as unknown as { __jogo: Game }).__jogo.estado().time < 2);
    // O piloto e a física repetem a mesma volta se a saída for igual: cada nova tentativa sai um pouco depois
    await page.evaluate(
      (wait) => (globalThis as unknown as { __jogo: Game }).__jogo.avancar(wait, () => undefined),
      i * 0.13,
    );
    await circle(page, seconds);
  }
}

/** Responde aos pedidos da lição 1 andando em volta do pátio. */
const moveWeight = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const g = (globalThis as unknown as { __jogo: Game }).__jogo;
    const path = [
      [28, 55],
      [-28, 55],
      [-28, -55],
      [28, -55],
    ];
    let corner = 0;
    let seen = '';
    let since = 0;
    let acting = false;
    g.avancar(120, (car, raw) => {
      raw.throttle = raw.brake = raw.steer = 0;
      const { feedback, phase } = g.modo().lesson;
      if (phase === 'concluida') return;
      const held = car.time - since;
      if (feedback !== seen || (acting && (held > 1.5 || car.speed < 5)))
        [seen, since, acting] = [feedback, car.time, false];
      const [x, z] = path[corner];
      const dx = x - car.position.x;
      const dz = z - car.position.z;
      if (Math.hypot(dx, dz) < 14) corner = (corner + 1) % 4;
      const a = Math.atan2(dx, dz) - Math.atan2(car.velocity.x, car.velocity.z);
      const off = Math.atan2(Math.sin(a), Math.cos(a)) * (180 / Math.PI);
      if (!acting && held > 0.6 && car.speed > 9 && Math.abs(off) < 15) [acting, since] = [true, car.time];
      if (!acting) {
        raw.steer = car.speed > 2 && Math.abs(off) > 3 ? Math.sign(off) : 0;
        raw.throttle = car.speed < 11 ? 1 : 0;
      } else if (/Freie\./.test(feedback)) raw.brake = 1;
      else if (/para trás\./.test(feedback)) raw.throttle = car.time - since > 0.4 ? 1 : 0;
      else raw.steer = /vire para a esquerda/.test(feedback) ? 1 : -1;
    });
  });

test('lição 1: demonstração, pular, prática até concluir, e o progresso fica salvo', async ({ page }) => {
  const problems = await open(page);
  await page.getByRole('button', { name: /começar pela Escola/ }).click();
  await expect(page.getByRole('heading', { name: /O peso do carro/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ver a demonstração' }).click();
  await expect(page.locator('[data-id=modetitle]')).toHaveText(/Demonstração: O peso do carro/);
  await page.getByRole('button', { name: 'Pular demonstração' }).click();
  await expect(page.locator('[data-id=modetitle]')).toHaveText('Lição 1: O peso do carro');
  expect((await game(page, (g) => g.modo())).lesson.phase).toBe('pratica');
  await moveWeight(page);
  expect((await game(page, (g) => g.modo())).lesson).toMatchObject({ phase: 'concluida', progress: 1 });
  await expect(page.getByText('✓ Lição concluída', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: /Próxima lição: Zerinho/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /continuar a Escola \(lição 2\)/ })).toBeVisible({
    timeout: 60_000,
  });
  await healthy(page, problems);
});

test('lição 8: a demonstração mostra o sintoma e, no fim, abre as perguntas', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await tab(page, 'Modos');
  await page.getByRole('radio', { name: /Escola de Drift/ }).click();
  await page.getByRole('button', { name: /^8/ }).click();
  await page.getByRole('button', { name: 'Ver a demonstração' }).click();
  await expect(page.locator('#hud')).toContainText('O defeito é deste carro, de propósito');
  await game(page, (g) => g.avancar(25, () => undefined));
  const question = page.getByRole('heading', { name: /Pergunta 1 de/ });
  await expect(question).toBeVisible();
  await page.locator('.answers button').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Pergunta \d de/ })).toBeVisible();
  await healthy(page, problems);
});

test('turbo grande: escolhe no Laboratório, a barra enche ao dirigir e a escolha sobrevive a recarregar', async ({
  page,
}) => {
  const problems = await open(page);
  await start(page);
  const bar = page.getByRole('img', { name: 'Pressão do turbo' });
  await expect(bar).toBeHidden();
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Avançado' }).click();
  await page.getByRole('button', { name: /^Turbo/ }).click();
  await page.getByRole('radio', { name: /Grande/ }).click();
  await page.getByRole('button', { name: 'Aplicar e ir à largada' }).click();
  await expect(bar).toBeVisible();
  const boost = await game(page, (g) => {
    const at: number[] = [];
    g.avancar(0.5, (_, raw) => (raw.throttle = 1));
    at.push(g.estado().boost);
    g.avancar(4, (_, raw) => (raw.throttle = 1));
    at.push(g.estado().boost);
    g.avancar(1.5, (_, raw) => (raw.throttle = 0));
    at.push(g.estado().boost);
    return at;
  });
  expect(boost[0]).toBeLessThan(0.5);
  expect(boost[1]).toBeGreaterThan(0.5);
  expect(boost[2]).toBeLessThan(0.05);
  await page.reload();
  await start(page);
  await expect(bar).toBeVisible();
  expect(await game(page, (g) => g.ajuste().turbo)).toBe(2);
  await healthy(page, problems);
});

test('lição 9: usa o carro com turbo grande, e a demonstração passa a vez ao jogador', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await tab(page, 'Modos');
  await page.getByRole('radio', { name: /Escola de Drift/ }).click();
  await page.getByRole('button', { name: /^9/ }).click();
  await page.getByRole('button', { name: 'Ver a demonstração' }).click();
  await expect(page.getByRole('img', { name: 'Pressão do turbo' })).toBeVisible();
  expect(await game(page, (g) => g.ajuste())).toMatchObject({ turbo: 2, powerCv: 340 });
  await game(page, (g) => g.avancar(60, () => undefined));
  await expect(page.locator('[data-id=modetitle]')).toHaveText('Lição 9: Turbo: acelerar antes');
  expect((await game(page, (g) => g.modo())).lesson.phase).toBe('pratica');
  await healthy(page, problems);
});

test('compara dois ajustes de ponta a ponta e vê o fantasma no replay', async ({ page }) => {
  test.setTimeout(150_000);
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await tab(page, 'Comparar');
  await page.getByRole('button', { name: 'Começar pelo lado A' }).click();
  await record(page, 'a', 3, 60);
  await expect(page.locator('[data-id=abtext]')).toHaveText('Lado A pronto. Mude um ajuste.');
  const measured = await game(page, (g) => g.comparacao().a.count);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Antes de começar' })).toBeVisible({ timeout: 60000 });
  await start(page);
  expect(await game(page, (g) => g.comparacao())).toMatchObject({ step: 'mudar', a: { count: measured } });
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Avançado' }).click();
  await page.getByRole('button', { name: /^Potência/ }).click();
  await page.getByRole('slider', { name: 'Potência' }).fill('360');
  await page.getByRole('button', { name: 'Aplicar e ir à largada' }).click();
  await record(page, 'b', 1, 25);
  await page.keyboard.press('o');
  await tab(page, 'Comparar');
  const early = await game(page, (g) => g.comparacao());
  expect(early.b.count).toBeGreaterThan(0);
  expect(early.b.count).toBeLessThan(3);
  await expect(page.getByText(/de 3 passadas/).last()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'falta medir' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Dirigir' }).click();
  await record(page, 'b', 3, 60);
  await page.keyboard.press('o');
  await tab(page, 'Comparar');
  expect(await game(page, (g) => g.comparacao())).toMatchObject({ step: 'pronto', result: { ready: true } });
  await expect(page.getByText(/Potência \(270 cv → 360 cv\)/)).toBeVisible();
  await expect(page.getByRole('cell', { name: /melhor|pior|igual/ }).first()).toBeVisible();
  // A tabela inteira ocupa lugar na tela, e nada passa por cima dela
  const gap = await page
    .locator('.table-wrap')
    .evaluate(
      (e) =>
        e.nextElementSibling!.getBoundingClientRect().top -
        e.querySelector('table')!.getBoundingClientRect().bottom,
    );
  expect(gap).toBeGreaterThanOrEqual(0);
  const position = page.getByRole('slider', { name: 'Posição no trecho' });
  await position.fill('49');
  await position.press('ArrowRight');
  await expect(page.locator('.track-position output')).toHaveText('50%');
  await expect(page.locator('.compare .plot-hair').first()).toHaveAttribute('style', /left: 50%/);
  await page.locator('.plots.compare').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/aftergrip-ab.png' });
  await page.getByRole('button', { name: 'Ver B com o fantasma de A' }).click();
  expect(await game(page, (g) => g.replay())).toMatchObject({ ghost: true });
  await page.getByRole('button', { name: 'Mesmo lugar da pista' }).click();
  await page.getByRole('button', { name: 'Tocar' }).click();
  await page.waitForFunction(() => {
    const r = (globalThis as unknown as { __jogo: Game }).__jogo.replay();
    return r !== null && r.time > 0.5;
  });
  await healthy(page, problems);
});

test('o treinador leva ao instante do replay e mostra os números', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await circle(page, 25);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Treinador' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Ver o instante e os números' }).click();
  await expect(page.getByRole('tab', { name: 'Replay' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.coach .evidence dd').first()).toBeVisible();
  const line = page.getByRole('slider', { name: 'Linha do tempo' });
  const at = Number(await line.inputValue());
  expect((await game(page, (g) => g.replay()))!.time).toBeCloseTo(at, 1);
  await line.fill('3');
  expect((await game(page, (g) => g.replay()))!.time).toBeCloseTo(3, 1);
  // O gráfico anda junto com o cursor
  await expect(page.locator('.plot-hair').first()).toBeVisible();
  await page.locator('.plot-area').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/aftergrip-replay.png' });
  // Com o desfoque ligado, o replay toca, troca de câmera e volta sem erro
  await tab(page, 'Opções');
  const blur = page.getByRole('checkbox', { name: /Desfoque de movimento no replay/ });
  await expect(blur).not.toBeChecked();
  await blur.check();
  await tab(page, 'Replay');
  await page.getByRole('button', { name: 'Tocar' }).click();
  await expect.poll(() => game(page, (g) => g.replay()?.time ?? 0)).toBeGreaterThan(0.3);
  await page.getByRole('button', { name: /^Câmera/ }).click();
  await page.getByRole('button', { name: 'Pausar' }).click();
  await page.getByRole('button', { name: 'Dirigir' }).click();
  expect(await game(page, (g) => g.replay())).toBeNull();
  await healthy(page, problems);
});

test('só com teclado: abre, anda pelas abas, muda ajuda, fecha; o corte medido some com a ajuda', async ({
  page,
}) => {
  const problems = await open(page);
  await start(page);
  await circle(page, 15);
  await page.keyboard.press('o');
  const chosen = page.getByRole('tab', { selected: true });
  await expect(chosen).toHaveText('Ajustes');
  await expect(chosen).toBeFocused();
  await expect(page.getByText(/cortaram em média/)).toBeVisible();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(chosen).toHaveText('Ajudas');
  await expect(chosen).toBeFocused();
  await page.getByRole('checkbox', { name: /ABS/ }).focus();
  await page.keyboard.press('Space');
  await page.getByRole('tab', { name: 'Ajustes' }).click();
  await expect(page.getByText(/cortaram em média/)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Ajudas' }).click();
  await page.getByRole('checkbox', { name: /ABS/ }).focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await healthy(page, problems);
});

test('importa, recusa texto inválido, guarda e apaga ajustes', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Prontos e salvos' }).click();
  const box = page.getByLabel('Importar: cole o texto aqui');
  await box.fill('{"schema":2,"name":"x"}');
  await page.getByRole('button', { name: 'Importar texto' }).click();
  await expect(page.getByText(/não é um ajuste válido.*Nada mudou/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aplicar e ir à largada' })).toBeDisabled();
  await page.getByRole('button', { name: /Muito ângulo/ }).click();
  await page.getByLabel('Nome do ajuste').fill('Meu ângulo');
  await page.getByRole('button', { name: 'Guardar o ajuste da tela' }).click();
  await expect(page.getByText('“Meu ângulo” guardado.')).toBeVisible();
  await page.getByRole('button', { name: 'Exportar Meu ângulo' }).click();
  const text = await page.locator('#export-text').inputValue();
  await page.reload();
  await start(page);
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Apagar Meu ângulo' }).click();
  await page.getByRole('button', { name: 'Apagar mesmo' }).click();
  await expect(page.getByText('Você ainda não guardou nenhum.')).toBeVisible();
  await box.fill(text);
  await page.getByRole('button', { name: 'Importar texto' }).click();
  await expect(page.getByText(/“Meu ângulo” importado e guardado/)).toBeVisible();
  // Nome longo sem espaço não alarga a tela
  await page.setViewportSize({ width: 390, height: 640 });
  await page.getByLabel('Nome do ajuste').fill('W'.repeat(60));
  await page.getByRole('button', { name: 'Guardar o ajuste da tela' }).click();
  await page.getByRole('button', { name: /Exportar WWW/ }).click();
  const body = page.getByRole('tabpanel');
  expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Aplicar e ir à largada' }).click();
  expect(await game(page, (g) => g.ajuste().powerCv)).toBe(JSON.parse(text).params.powerCv);
  await healthy(page, problems);
});

test('importação com cota esgotada mantém o rascunho e avisa que não guardou', async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Prontos e salvos' }).click();
  await page.getByRole('button', { name: /Muito ângulo/ }).click();
  await page.getByRole('button', { name: 'Exportar o ajuste da tela' }).click();
  const text = await page.locator('#export-text').inputValue();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Aplicar e ir à largada' })).toBeDisabled();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Cota cheia', 'QuotaExceededError');
    };
  });
  await page.locator('#import-text').fill(text);
  await page.getByRole('button', { name: 'Importar texto' }).click();
  await expect(page.getByText(/importado.*não guardado.*Exportar/)).toBeVisible();
  await expect(page.getByText('Você ainda não guardou nenhum.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aplicar e ir à largada' })).toBeEnabled();
  await page.reload();
  await start(page);
  await page.keyboard.press('o');
  await expect(page.getByText('Você ainda não guardou nenhum.')).toBeVisible();
});

test('mudar volume numa segunda aba preserva o ajuste salvo na primeira', async ({ page, context }) => {
  await open(page);
  await start(page);
  const other = await context.newPage();
  await open(other);
  await start(other);
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Prontos e salvos' }).click();
  await page.getByLabel('Nome do ajuste').fill('Curva');
  await page.getByRole('button', { name: 'Guardar o ajuste da tela' }).click();
  await expect(page.getByText('“Curva” guardado.')).toBeVisible();
  await other.keyboard.press('o');
  await tab(other, 'Opções');
  await other.getByRole('slider', { name: /Volume/ }).press('Home');
  await expect
    .poll(() => other.evaluate(() => JSON.parse(localStorage.getItem('porto-jacui.v1')!).options.volume))
    .toBe(0);
  await page.reload();
  await start(page);
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Prontos e salvos' }).click();
  await expect(page.getByRole('button', { name: 'Exportar Curva' })).toBeVisible();
  await tab(page, 'Opções');
  await expect(page.getByRole('slider', { name: /Volume/ })).toHaveValue('0');
});

test('troca de área e clima várias vezes sem erro e sem a memória crescer', async ({ page }) => {
  test.setTimeout(170_000);
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await tab(page, 'Modos');
  const visit = async (name: RegExp, want: Partial<ReturnType<Game['lugar']>>): Promise<void> => {
    await page.getByRole('radio', { name }).click();
    await expect.poll(() => game(page, (g) => g.lugar()), { timeout: 60_000 }).toMatchObject(want);
    await expect(page.getByRole('radio', { name })).toHaveAttribute('aria-checked', 'true', {
      timeout: 60_000,
    });
  };
  const sizes: Record<string, number>[] = [];
  for (let i = 0; i < 2; i++) {
    await visit(/Molhado/, { weather: 'molhado' });
    await visit(/Volta do Farol/, { area: 'volta-do-farol-velho' });
    await visit(/Seco/, { weather: 'seco' });
    await visit(/Pátio/, { weather: 'seco' });
    sizes.push(await game(page, (g) => g.memoria()));
  }
  expect(sizes[1]).toEqual(sizes[0]);
  await page.getByRole('radio', { name: /Desafio/ }).click();
  await expect.poll(() => game(page, (g) => g.modo().mode)).toBe('desafio');
  await page.getByRole('button', { name: 'Dirigir' }).click();
  await circle(page, 25);
  await expect(page.locator('[data-id=total]')).not.toHaveText('0');
  await healthy(page, problems);
});

test('troca uma tecla, avisa o conflito e volta ao padrão', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await tab(page, 'Opções');
  await page.getByRole('button', { name: 'Trocar a tecla W de Acelerar' }).click();
  await page.keyboard.press('i');
  await expect(page.getByRole('button', { name: 'Trocar a tecla I de Acelerar' })).toBeVisible();
  await page.getByRole('button', { name: 'Trocar a tecla C de Trocar câmera' }).click();
  await page.keyboard.press('r');
  await expect(page.getByText(/a tecla R já é de “Voltar à largada”/)).toBeVisible();
  await page.getByRole('button', { name: 'Trocar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Trocar a tecla C de Voltar à largada' })).toBeVisible();
  await page.reload();
  await start(page);
  await page.keyboard.down('i');
  await page.waitForFunction(
    () => (globalThis as unknown as { __jogo: Game }).__jogo.estado().speed > 3,
    null,
    { timeout: 40_000 },
  );
  await page.keyboard.up('i');
  await page.keyboard.press('o');
  await tab(page, 'Opções');
  await page.getByRole('button', { name: 'Voltar às teclas de fábrica' }).click();
  await expect(page.getByRole('button', { name: 'Trocar a tecla W de Acelerar' })).toBeVisible();
  await healthy(page, problems);
});

/** Controle simulado no formato padrão do navegador. Não substitui o teste com um controle real. */
async function fakePad(page: Page): Promise<(button: number, value: number, axis?: number) => Promise<void>> {
  await page.addInitScript(() => {
    const shakes: { type: string; strong: number; weak: number }[] = [];
    const pad = {
      id: 'Controle de teste',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      vibrationActuator: {
        effects: ['dual-rumble'],
        playEffect: (type: string, p: { strongMagnitude: number; weakMagnitude: number }) => {
          shakes.push({ type, strong: p.strongMagnitude, weak: p.weakMagnitude });
          return Promise.resolve('complete');
        },
        reset: () => {
          shakes.push({ type: 'parou', strong: 0, weak: 0 });
          return Promise.resolve('complete');
        },
      },
    };
    Object.assign(globalThis, { __pad: pad, __shakes: shakes });
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  return (button, value, axis = 0) =>
    page.evaluate(
      ([b, v, x]) => {
        const { __pad: pad } = globalThis as unknown as {
          __pad: { axes: number[]; buttons: { pressed: boolean; value: number }[] };
        };
        pad.axes[0] = x;
        Object.assign(pad.buttons[b], { value: v, pressed: v > 0.1 });
      },
      [button, value, axis] as const,
    );
}

test('controle: gatilho pela metade é meio acelerador, analógico vira, A puxa o freio de mão e Start pausa', async ({
  page,
}) => {
  const set = await fakePad(page);
  const input = (): Promise<{ throttle: number; steer: number; handbrake: number }> =>
    page.evaluate(() => {
      const { __jogo: g } = globalThis as unknown as {
        __jogo: { estado(): { input: { throttle: number; steer: number; handbrake: number } } };
      };
      return { ...g.estado().input };
    });
  const problems = await open(page);
  await start(page);
  await set(7, 0.5);
  await expect.poll(async () => (await input()).throttle).toBeGreaterThan(0.4);
  expect((await input()).throttle).toBeLessThan(0.55);
  await expect.poll(() => game(page, (g) => g.estado().speed), { timeout: 20_000 }).toBeGreaterThan(4);
  await set(7, 0, -0.8);
  await expect.poll(async () => (await input()).steer).toBeGreaterThan(0.1);
  await set(0, 1);
  await expect.poll(async () => (await input()).handbrake).toBe(1);
  await set(0, 0);
  await set(9, 1);
  await expect(page.getByRole('tablist')).toBeVisible();
  await tab(page, 'Opções');
  await expect(page.getByText('Controle de teste')).toBeVisible();
  await page.getByText('O que cada botão faz', { exact: true }).click();
  await expect(page.getByText('RT ou R2')).toBeVisible();
  await healthy(page, problems);
});

test('só com o controle: começa, anda pelo menu, muda um ajuste, troca de aba, volta e sente o carro vibrar', async ({
  page,
}) => {
  const set = await fakePad(page);
  // Aperta e solta por alguns quadros, como um dedo. No menu, o relógio da página só anda aqui: num PC lento,
  // o toque cairia entre dois quadros e se perderia, ou passaria de 0,4 s e contaria como segurar
  const press = async (button: number): Promise<void> => {
    await set(button, 1);
    await page.clock.runFor(80);
    await set(button, 0);
    await page.clock.runFor(80);
  };
  const [A, B, RB, UP, DOWN, RIGHT] = [0, 1, 5, 12, 13, 15];
  const focused = (): Promise<string> =>
    page.evaluate(() => document.activeElement?.id || (document.activeElement?.textContent ?? ''));
  const walk = async (button: number, to: string, limit = 40): Promise<void> => {
    for (let i = 0; i < limit && !(await focused()).includes(to); i++) await press(button);
    expect(await focused()).toContain(to);
  };
  const shakes = (): Promise<{ type: string; strong: number; weak: number }[]> =>
    page.evaluate(
      () =>
        (globalThis as unknown as { __shakes: { type: string; strong: number; weak: number }[] }).__shakes,
    );

  await page.clock.install();
  const problems = await open(page);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await press(DOWN);
  expect(await focused()).toBe('start');
  await press(A);
  await expect(page.getByRole('tablist')).toBeHidden();

  // Direcional para cima abre os ajustes; segurar não sai andando pelo menu
  await set(UP, 1);
  await page.clock.runFor(80);
  await expect(page.getByRole('tab', { name: 'Ajustes' })).toHaveAttribute('aria-selected', 'true');
  await page.clock.runFor(700);
  expect(await focused()).toContain('Ajustes');
  await set(UP, 0);
  await page.clock.runFor(80);
  await expect(page.locator('.pad-tips')).toBeVisible();

  // Desce até o primeiro controle deslizante e muda o valor
  const range = (): Promise<string | null> =>
    page.evaluate(() => {
      const e = document.activeElement;
      return e instanceof HTMLInputElement && e.type === 'range' ? e.value : null;
    });
  for (let i = 0; i < 25 && (await range()) === null; i++) await press(DOWN);
  const before = await range();
  expect(before).not.toBeNull();
  await press(RIGHT);
  expect(Number(await range())).toBeGreaterThan(Number(before));

  // Abas pelos botões de ombro
  for (let i = 0; i < 4; i++) await press(RB);
  await expect(page.getByRole('tab', { name: 'Opções' })).toHaveAttribute('aria-selected', 'true');
  await walk(UP, 'Opções');
  await press(DOWN);
  expect(await page.evaluate(() => document.activeElement?.closest('nav') === null)).toBe(true);
  await press(B);
  await expect(page.getByRole('tablist')).toBeHidden();

  await page.clock.resume();
  // Acelerador no fundo e freio de mão: a traseira escorrega e o controle vibra; o menu para tudo
  await set(7, 1, -0.9);
  await expect.poll(() => game(page, (g) => g.estado().speed), { timeout: 20_000 }).toBeGreaterThan(8);
  await set(0, 1, -0.9);
  await expect
    .poll(async () => Math.max(0, ...(await shakes()).map((x) => x.weak)), { timeout: 20_000 })
    .toBeGreaterThan(0.1);
  await set(0, 0);
  await set(7, 0);
  await set(9, 1);
  await expect(page.getByRole('tablist')).toBeVisible();
  await expect.poll(async () => (await shakes()).at(-1)?.type).toBe('parou');
  await healthy(page, problems);
});

test('ajuste mudado logo depois de abrir o item não trava a tela de Ajustes', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await page.getByRole('button', { name: 'Avançado' }).click();
  // Tudo antes do próximo quadro, como num celular lento: a garagem ainda não soube qual peça destacar
  await page.evaluate(async () => {
    const button = (text: string): HTMLElement =>
      [...document.querySelectorAll<HTMLElement>('#menu button')].find((b) =>
        b.textContent.startsWith(text),
      )!;
    button('Potência').click();
    while (!document.getElementById('powerCv')) await Promise.resolve();
    const slider = document.getElementById('powerCv') as HTMLInputElement;
    slider.value = '420';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('[data-param=powerCv]')).toHaveText('420 cv');
  await expect(page.locator('.stage')).toContainText('Motor');
  await page.getByRole('button', { name: 'Direção' }).click();
  await expect(page.getByRole('button', { name: /^Camber dianteiro/ })).toBeVisible();
  await healthy(page, problems);
});

test('garagem: o carro acompanha o ajuste, gira, esconde e devolve o jogo como estava', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await circle(page, 4);
  await page.keyboard.press('o');
  const shown = (): Promise<unknown> => page.evaluate('globalThis.__jogo.garagem()');
  await expect.poll(shown).toBe(true);
  const before = await page.evaluate('JSON.stringify(globalThis.__jogo.estado().position)');
  const stage = page.locator('.stage');
  await expect(stage).toContainText('Seu carro com o ajuste da tela');
  await page.getByRole('slider', { name: 'Equilíbrio' }).press('ArrowRight');
  await expect(stage).toContainText('Barra estabilizadora de trás + Barra estabilizadora da frente');
  await page.getByRole('button', { name: 'Avançado' }).click();
  for (const [group, item, part] of [
    ['Motor e câmbio', /^Potência/, 'Motor'],
    ['Direção', /^Convergência dianteira/, 'Aumentada 8 vezes'],
    ['Suspensão', /^Altura do carro/, 'Altura livre'],
    ['Peso', /^Peso na frente|^Distribuição/, 'Centro do peso'],
  ] as const) {
    await page.locator('.chips').getByRole('button', { name: group }).click();
    await page.locator('.param-head').filter({ hasText: item }).click();
    await expect(stage).toContainText(part);
  }
  await page.getByRole('button', { name: 'Girar o carro para a direita' }).click();
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(320, 240, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Esconder o carro' }).click();
  await expect(stage).toHaveCount(0);
  await expect.poll(shown).toBe(false);
  await page.getByRole('button', { name: 'Ver no carro' }).click();
  await expect.poll(shown).toBe(true);
  // A simulação ficou parada o tempo todo
  expect(await page.evaluate('JSON.stringify(globalThis.__jogo.estado().position)')).toBe(before);
  await page.getByRole('button', { name: 'Dirigir' }).click();
  await expect.poll(shown).toBe(false);
  await healthy(page, problems);
});

test('lição 4 mostra o freio de mão remapeado', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  await tab(page, 'Opções');
  await page.getByRole('button', { name: 'Trocar a tecla Espaço de Freio de mão' }).click();
  await page.keyboard.press('v');
  await tab(page, 'Modos');
  await page.getByRole('radio', { name: /Escola de Drift/ }).click();
  await page.getByRole('button', { name: /^4/ }).click();
  await expect(page.locator('.steps')).toContainText('aperte V por menos de meio segundo');
  await expect(page.locator('.steps')).not.toContainText('Espaço');
  await healthy(page, problems);
});
