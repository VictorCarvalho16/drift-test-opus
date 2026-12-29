import { expect, test } from '@playwright/test';

const SIZES = [
  [390, 640],
  [600, 500],
  [858, 600],
  [862, 620],
  [1024, 700],
  [1280, 720],
  [1920, 1080],
] as const;

test('janela de qualquer tamanho, sem toque: nenhum quadro do painel cobre outro nem sai da tela', async ({
  page,
}) => {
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
  await page.goto('/?w=320&h=180&sempausa');
  await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
  await expect(page.locator('.hud-fps')).toHaveText(/^\d+ FPS ↓\d+$/);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const boxes = await page
      .locator(
        '#hud .panel:visible, #hud .hud-angle, #hud .hud-setup:visible, #hud .hud-keys:visible, #hud .assist:visible',
      )
      .evaluateAll((list) =>
        list.map((e) => {
          const r = e.getBoundingClientRect();
          return { name: e.className, l: r.left, t: r.top, r: r.right, b: r.bottom };
        }),
      );
    expect(boxes.length).toBeGreaterThanOrEqual(4);
    for (const [i, a] of boxes.entries()) {
      const where = `${width}×${height}: ${a.name}`;
      expect(Math.min(a.l, a.t), where).toBeGreaterThanOrEqual(-0.5);
      expect(a.r, where).toBeLessThanOrEqual(width + 0.5);
      expect(a.b, where).toBeLessThanOrEqual(height + 0.5);
      for (const c of boxes.slice(i + 1)) {
        const over =
          Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1;
        expect(over, `${where} cobre ${c.name}`).toBe(false);
      }
    }
    expect(
      await page.locator('.speed-foot').evaluate((e) => e.scrollWidth - e.clientWidth),
      `${width}×${height}: giro e FPS`,
    ).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/painel-${width}.png` });
  }
});

test('menu: em nenhuma aba e nenhum tamanho algo sai pela lateral', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?w=160&h=90&sempausa');
  await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
  await page.evaluate(() => {
    const go = (_: unknown, raw: { throttle: number }): void => void (raw.throttle = 1);
    (globalThis as unknown as { __jogo: { avancar(s: number, f: typeof go): void } }).__jogo.avancar(4, go);
  });
  await page.keyboard.press('Escape');
  // O teste mede o layout das abas. Pause a renderização 3D enquanto o navegador redimensiona o menu.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.evaluate(() => document.fonts.ready);
  const small = [
    [667, 330],
    [750, 342],
    [780, 340],
    [844, 390],
    [390, 844],
    [320, 568],
  ] as const;
  for (const [width, height] of [...SIZES, ...small]) {
    await page.setViewportSize({ width, height });
    for (const name of ['Modos', 'Ajustes', 'Replay', 'Comparar', 'Ajudas', 'Opções']) {
      await page.getByRole('tab', { name }).click();
      const out = await page
        .locator('.menu :is(button, h2, h3, p, input, select, table, svg):visible')
        .evaluateAll((list) => {
          const { left, right } = document.querySelector('.menu')!.getBoundingClientRect();
          return list
            .filter((e) => !e.closest('.scroll, .table'))
            .map((e) => ({ r: e.getBoundingClientRect(), text: e.textContent.slice(0, 30) || e.tagName }))
            .filter(({ r }) => r.width > 0 && (r.left < left - 1 || r.right > right + 1))
            .map(({ text }) => text);
        });
      expect(out, `${width}×${height}, ${name}`).toEqual([]);
      // Nome de aba não pode vazar do próprio botão
      const wide = await page
        .getByRole('tab')
        .evaluateAll((list) => list.filter((e) => e.scrollWidth > e.clientWidth + 6).length);
      expect(wide, `${width}×${height}, abas`).toBe(0);
    }
  }
});

test('perfil do painel: esconde blocos, sobrevive a recarregar e a Telemetria devolve tudo', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('porto-jacui.v1')) return;
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({
        options: { quality: 'baixo', backend: 'webgl', volume: 0.6, calm: false, hudScale: 100 },
      }),
    );
  });
  const open = async (): Promise<void> => {
    await page.goto('/?w=160&h=90&sempausa');
    await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
  };
  const choose = async (profile: string, input?: string): Promise<void> => {
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Opções' }).click();
    await page.getByLabel('Perfil do painel').selectOption(profile);
    if (input) {
      await page.getByLabel('Comandos na tela').selectOption(input);
      await page.getByRole('checkbox', { name: /Mostrar FPS/ }).check();
    }
    await page.keyboard.press('Escape');
    // A gravação do perfil espera por Web Locks e pode terminar depois da pintura do HUD.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const saved = JSON.parse(localStorage.getItem('porto-jacui.v1') ?? '{}') as {
            options?: Record<string, unknown>;
          };
          return saved.options;
        }),
      )
      .toMatchObject({ hudProfile: profile, ...(input ? { inputPanel: input, showFps: true } : {}) });
  };
  const shows = async (angle: boolean, tires: boolean): Promise<void> => {
    await expect(page.locator('.hud-speed')).toBeVisible();
    await expect(page.locator('.hud-angle')).toBeVisible({ visible: angle });
    await expect(page.locator('.hud-tires')).toBeVisible({ visible: tires });
    await expect(page.locator('.hud-input')).toBeVisible({ visible: tires });
  };
  await open();
  await shows(true, true);
  await choose('imersivo');
  await shows(false, false);
  await open();
  await shows(false, false);
  await choose('padrao');
  await shows(true, false);
  await choose('telemetria');
  await shows(true, true);
  // Comandos e FPS valem em qualquer perfil e sobrevivem a recarregar
  await expect(page.locator('.hud-fps')).toBeHidden();
  await choose('imersivo', 'sempre');
  await open();
  await expect(page.locator('.hud-input')).toBeVisible();
  await expect(page.locator('.hud-tires')).toBeHidden();
  await expect(page.locator('.hud-fps')).toHaveText(/FPS/, { timeout: 20_000 });
  await choose('telemetria', 'nunca');
  await expect(page.locator('.hud-input')).toBeHidden();
  await expect(page.locator('.hud-tires')).toBeVisible();
});

test('fumaça e sombra têm nível próprio: a fumaça muda na hora, a sombra ao recarregar', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  // Opções salvas antes destes seletores existirem continuam valendo
  await page.addInitScript(() => {
    if (localStorage.getItem('porto-jacui.v1')) return;
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({
        options: { quality: 'baixo', backend: 'webgl', volume: 0.3, calm: false, hudScale: 100 },
      }),
    );
  });
  const options = async (): Promise<void> => {
    await page.goto('/?w=160&h=90&sempausa');
    await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Opções' }).click();
  };
  await options();
  const smoke = page.locator('#smoke');
  const shadow = page.locator('#shadow');
  await expect(smoke).toHaveValue('auto');
  await expect(shadow).toHaveValue('auto');
  await expect(smoke.locator('option').first()).toHaveText('Automática (baixa)');
  for (const level of ['alta', 'media', 'desligada', 'baixa']) {
    await smoke.selectOption(level);
    await page.keyboard.press('Escape');
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.press('Escape');
  }
  await shadow.selectOption('desligada');
  // A troca de página pode interromper a gravação assíncrona via Web Locks.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('porto-jacui.v1') ?? '{}') as {
          options?: { shadow?: string };
        };
        return saved.options?.shadow;
      }),
    )
    .toBe('desligada');
  await options();
  await expect(smoke).toHaveValue('baixa');
  await expect(shadow).toHaveValue('desligada');
  expect(problems).toEqual([]);
});

test('nitidez: muda o tamanho do desenho na hora, sem mudar o tamanho na tela, e fica salva', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const options = async (): Promise<void> => {
    await page.goto('/?sempausa');
    await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Opções' }).click();
  };
  const size = (): Promise<number[]> =>
    page
      .locator('#view')
      .evaluate((c: HTMLCanvasElement) => [c.width, c.height, c.clientWidth, c.clientHeight]);
  await options();
  const field = page.locator('#sharpness');
  await expect(field).toHaveValue('auto');
  expect(await size()).toEqual([640, 360, 640, 360]);
  await expect(field.locator('option').last()).toHaveText('Máxima (1280 × 720)');
  await field.selectOption('maxima');
  expect(await size()).toEqual([1280, 720, 640, 360]);
  await field.selectOption('alta');
  expect(await size()).toEqual([960, 540, 640, 360]);
  await options();
  await expect(field).toHaveValue('alta');
  expect(await size()).toEqual([960, 540, 640, 360]);
});
