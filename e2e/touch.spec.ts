import type { DriverInput } from '../src/contracts';
import { devices, expect, test, type CDPSession, type Page } from '@playwright/test';

interface Game {
  estado(): { time: number; speed: number; driftAngle: number; input: DriverInput };
  erros: string[];
}
const phone = devices['iPhone 14'];
test.use({
  viewport: phone.viewport,
  userAgent: phone.userAgent,
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
type Car = ReturnType<Game['estado']>;
const car = (page: Page): Promise<Car> =>
  page.evaluate(() => {
    const { time, speed, driftAngle, input } = (globalThis as unknown as { __jogo: Game }).__jogo.estado();
    return { time, speed, driftAngle, input };
  });
/** Com o relógio da página parado, avança quadro a quadro até a condição: o dedo solta na hora certa em qualquer PC. */
async function until(page: Page, done: (c: Car) => boolean, seconds = 10): Promise<void> {
  for (let t = 0; t < seconds; t += 0.05) {
    if (done(await car(page))) return;
    await page.clock.fastForward(50);
  }
  expect(done(await car(page)), `em ${seconds} s de jogo: ${done.toString()}`).toBe(true);
}

/** Dedos na tela agora, pelo nome do botão. */
async function press(
  page: Page,
  cdp: CDPSession,
  ...names: string[]
): Promise<{ id: number; x: number; y: number }[]> {
  const touchPoints = [];
  for (const [id, name] of names.entries()) {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
    touchPoints.push({ id, x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }
  if (!touchPoints.length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints });
  else {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
  }
  return touchPoints;
}

for (const [name, size] of [
  ['em pé', phone.viewport],
  ['deitado', { width: 750, height: 342 }],
] as const)
  test(`celular ${name}: dirige e entra em drift só com toque`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(e.message));
    await page.setViewportSize(size);
    await page.addInitScript(() =>
      localStorage.setItem(
        'porto-jacui.v1',
        JSON.stringify({
          setup: null,
          previous: null,
          assists: {
            driftSteer: true,
            spinControl: true,
            angleLimit: true,
            smoothing: true,
            abs: true,
            autoGear: true,
          },
          options: { quality: 'baixo', backend: 'webgl', volume: 0.6, calm: false, hudScale: 100 },
        }),
      ),
    );
    await page.clock.install();
    await page.goto('/?w=320&h=180');
    await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).tap({ timeout: 60_000 });

    // Todo botão cabe na tela e nenhum cobre outro
    const boxes = await page.locator('#touch button, #touch [data-hold]').evaluateAll((list) =>
      list.map((e) => {
        const r = e.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      }),
    );
    expect(boxes).toHaveLength(10);
    boxes.forEach(([l, t, r, b], i) => {
      expect(l).toBeGreaterThanOrEqual(0);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(size.width);
      expect(b).toBeLessThanOrEqual(size.height);
      expect(Math.min(r - l, b - t)).toBeGreaterThanOrEqual(43);
      for (const [l2, t2, r2, b2] of boxes.slice(i + 1))
        expect(l < r2 && l2 < r && t < b2 && t2 < b).toBe(false);
    });

    const cdp = await page.context().newCDPSession(page);
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 5000);
    await press(page, cdp, 'Acelerar');
    await until(page, (c) => c.speed > 14);
    await press(page, cdp);
    await press(page, cdp, 'Virar à esquerda', 'Freio de mão');
    const begin = (await car(page)).time;
    // Freio de mão curto: a partir de 0,6 s, com o volante todo virado, o carro perde velocidade e o drift morre
    await until(page, (c) => c.time > begin + 0.3);
    // O polegar direito vai do freio de mão para o acelerador
    await press(page, cdp, 'Virar à esquerda', 'Acelerar');
    await until(page, (c) => c.driftAngle > 0.35);
    await page.clock.runFor(100);
    await expect(page.locator('[data-id=verdict]')).toHaveText('Ângulo bom');
    // O painel só calcula a média das ajudas depois de 1 s de drift
    const drifting = (await car(page)).time;
    await until(page, (c) => c.time > drifting + 1.5);
    await press(page, cdp);
    await page.clock.resume();
    await expect(page.locator('#touch .on')).toHaveCount(0);

    await page.getByRole('button', { name: 'Largada' }).tap();
    await expect.poll(async () => (await car(page)).speed, { timeout: 20_000 }).toBeLessThan(1);
    await page.getByRole('button', { name: 'Ajustes' }).tap();
    await expect(page.locator('#touch')).toBeHidden();
    await expect(page.getByRole('tab', { name: 'Ajustes' })).toBeVisible();
    const cut = await page.getByText(/cortaram em média/).textContent();
    const percent = Number(/média (\d+)%/.exec(cut!)![1]);
    expect(percent).toBeGreaterThan(5);
    expect(percent).toBeLessThanOrEqual(100);
    await page.getByRole('button', { name: 'Dirigir' }).tap();
    await expect(page.locator('#touch')).toBeVisible();
    expect(problems).toEqual([]);
  });

test('celular de qualquer tamanho: os botões não cobrem uns aos outros nem o painel', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({
        options: {
          quality: 'baixo',
          backend: 'webgl',
          volume: 0.6,
          calm: false,
          hudScale: 100,
          showFps: true,
        },
      }),
    ),
  );
  await page.goto('/?w=160&h=90&sempausa');
  await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).tap({ timeout: 60_000 });
  await expect(page.locator('.hud-fps')).toHaveText(/FPS/);
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [568, 320],
    [667, 330],
    [750, 342],
    [812, 375],
    [844, 390],
    [870, 400],
  ] as const) {
    await page.setViewportSize({ width, height });
    const boxes = await page
      .locator('#touch button, #touch [data-hold], #hud .panel:visible, #hud .hud-angle')
      .evaluateAll((list) =>
        list.map((e) => {
          const r = e.getBoundingClientRect();
          const name = e.getAttribute('aria-label') ?? (e.textContent.trim().slice(0, 20) || e.className);
          return { name, l: r.left, t: r.top, r: r.right, b: r.bottom };
        }),
      );
    expect(
      await page.locator('.speed-foot').evaluate((e) => e.scrollWidth - e.clientWidth),
      `${width}×${height}: giro e FPS`,
    ).toBeLessThanOrEqual(0);
    expect(boxes.length).toBeGreaterThan(10);
    const over = boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter(
          (c) => Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1,
        )
        .map((c) => `${a.name} × ${c.name}`),
    );
    expect(over, `${width}×${height}`).toEqual([]);
    expect(Math.min(...boxes.map((b) => Math.min(b.l, b.t, width - b.r, height - b.b)))).toBeGreaterThan(-1);
  }
});

test('embreagem independente com três dedos, saída do botão, cancelamento e pausa', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({
        options: { quality: 'baixo', backend: 'webgl', volume: 0.6, calm: false, hudScale: 100 },
      }),
    ),
  );
  await page.clock.install();
  await page.goto('/?w=160&h=90&sempausa');
  await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).tap({ timeout: 60000 });
  const clutch = page.getByRole('button', { name: 'Embreagem', exact: true });
  const cdp = await page.context().newCDPSession(page);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 5000);
  const touchPoints = await press(page, cdp, 'Virar à esquerda', 'Acelerar', 'Embreagem');
  await page.clock.fastForward(50);
  await expect(clutch).toHaveAttribute('aria-pressed', 'true');
  const driving = async (value: number): Promise<void> => {
    const { input } = await car(page);
    expect(input.clutch).toBe(value);
    await expect(page.locator('[data-id=clutchvalue]')).toHaveText(value * 100 + '%');
    expect(input.handbrake).toBe(0);
    expect(input.throttle).toBeGreaterThan(0);
    expect(input.steer).toBeGreaterThan(0);
  };
  await driving(1);
  // Só o terceiro dedo deixa o botão, mantendo os outros dois apoiados.
  const off = [...touchPoints.slice(0, 2), { id: 2, x: 190, y: 420 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: off });
  await page.clock.fastForward(50);
  await expect(clutch).toHaveAttribute('aria-pressed', 'false');
  await driving(0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
  await page.clock.fastForward(50);
  await driving(1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.clock.fastForward(50);
  await expect(page.locator('#touch .on')).toHaveCount(0);
  expect((await car(page)).input.clutch).toBe(0);
  await press(page, cdp, 'Embreagem');
  await expect(clutch).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(clutch).toBeHidden();
  await press(page, cdp);
  await page.keyboard.press('Escape');
  await page.clock.fastForward(50);
  await expect(clutch).toBeVisible();
  await expect(clutch).toHaveAttribute('aria-pressed', 'false');
  expect((await car(page)).input.clutch).toBe(0);
});
