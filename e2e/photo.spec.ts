import { readFileSync } from 'node:fs';
import { devices, expect, test, type Download, type Page } from '@playwright/test';

interface Raw {
  throttle: number;
  steer: number;
}
interface Game {
  estado(): { time: number };
  foto(): { at: [number, number, number]; zoom: number } | null;
  replay(): { time: number; playing: boolean } | null;
  avancar(seconds: number, pilot: (car: unknown, raw: Raw) => void): void;
  erros: string[];
  problemas: string[];
}
const game = <T>(page: Page, f: (g: Game) => T): Promise<T> =>
  page.evaluate(`(${f.toString()})(globalThis.__jogo)`);

/** Abre em WebGL 2, na qualidade baixa, e dirige alguns segundos. */
async function drive(page: Page, size = 'w=320&h=180&', place = {}): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(
    (extra) =>
      localStorage.setItem(
        'porto-jacui.v1',
        JSON.stringify({
          options: { quality: 'baixo', backend: 'webgl', volume: 0, calm: false, hudScale: 100 },
          ...extra,
        }),
      ),
    place,
  );
  await page.goto(`/?${size}sempausa`);
  await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
  await game(page, (g) => g.avancar(3, (_, raw) => void (raw.throttle = 1)));
  return problems;
}
const at = async (page: Page): Promise<[number, number, number]> => (await game(page, (g) => g.foto()))!.at;
/** O arquivo é um PNG do tamanho certo e tem imagem de verdade, não uma tela de uma cor só. */
async function picture(page: Page, d: Download): Promise<void> {
  expect(d.suggestedFilename()).toMatch(/^porto-jacui-\d{4}-\d\d-\d\d-\d\dh\d\dm\d\d\.png$/);
  const data = readFileSync(await d.path()).toString('base64');
  const seen = await page.evaluate(async (b64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const c = canvas.getContext('2d')!;
    c.drawImage(image, 0, 0);
    const { data: px } = c.getImageData(0, 0, image.width, image.height);
    const colors = new Set<number>();
    let clear = 0;
    for (let i = 0; i < px.length; i += 4) {
      colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
      if (px[i + 3] < 255) clear++;
    }
    return { size: [image.width, image.height], colors: colors.size, clear };
  }, data);
  expect(seen.size).toEqual([320, 180]);
  expect(seen.colors).toBeGreaterThan(500);
  expect(seen.clear).toBe(0);
}

test('modo foto: congela, esconde o painel, a câmera anda, salva a imagem e volta a dirigir', async ({
  page,
}) => {
  const problems = await drive(page);
  await expect(page.locator('#hud')).toBeVisible();
  await page.keyboard.press('f');
  const bar = page.getByRole('group', { name: 'Modo foto' });
  await expect(bar).toBeVisible();
  await expect(page.locator('#hud')).toBeHidden();
  const time = await game(page, (g) => g.estado().time);

  // Teclas, mouse e roda mexem na câmera
  const first = await at(page);
  const { zoom } = (await game(page, (g) => g.foto()))!;
  await page.keyboard.down('e');
  await expect.poll(async () => (await at(page))[1]).toBeGreaterThan(first[1] + 0.3);
  await page.keyboard.up('e');
  await page.mouse.move(600, 200);
  await page.mouse.wheel(0, -200);
  // Um toque da roda aproxima perto de 20%, e a barra acompanha
  await expect
    .poll(async () => (await game(page, (g) => g.foto()))!.zoom / zoom)
    .toBeCloseTo(Math.pow(2, 1 / 4), 2);
  await expect(bar.locator('label span')).toHaveText('1,2×');

  // Sem a barra não sobra nada na tela; a câmera e o salvamento continuam, e um clique traz a barra de volta
  await page.keyboard.press('h');
  await expect(bar).toBeHidden();
  expect(await page.locator('#menu').innerText()).toBe('');
  const saving = page.waitForEvent('download');
  await page.keyboard.press('g');
  await picture(page, await saving);
  await page.mouse.click(600, 200);
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('status')).toContainText('Foto de 320 × 180 nos downloads');
  await expect(bar.getByRole('img')).toBeVisible();
  // Arrastar gira, e não conta como clique
  await page.keyboard.press('h');
  await page.mouse.down();
  await page.mouse.move(700, 240, { steps: 4 });
  await page.mouse.up();
  await expect(bar).toBeHidden();

  // O jogo ficou parado o tempo todo e volta de onde estava
  expect(await game(page, (g) => g.estado().time)).toBe(time);
  await page.keyboard.press('Escape');
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#menu')).toBeHidden();
  expect(await game(page, (g) => g.foto())).toBeNull();
  await expect.poll(() => game(page, (g) => g.estado().time)).toBeGreaterThan(time);
  expect(problems).toEqual([]);
  expect(await game(page, (g) => [...g.erros, ...g.problemas])).toEqual([]);
});

test('modo foto no replay: fotografa o instante escolhido e volta para ele', async ({ page }) => {
  const problems = await drive(page);
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Replay' }).click();
  const slider = page.getByRole('slider', { name: 'Linha do tempo' });
  await slider.fill('1.5');
  await page.getByRole('button', { name: 'Tocar' }).click();
  await page.getByRole('button', { name: 'Foto', exact: true }).click();
  const bar = page.getByRole('group', { name: 'Modo foto' });
  await expect(bar).toBeVisible();
  const paused = await game(page, (g) => g.replay());
  expect(paused).toMatchObject({ playing: false });
  expect(paused!.time).toBeGreaterThanOrEqual(1.5);
  const saving = page.waitForEvent('download');
  await bar.getByRole('button', { name: 'Salvar foto' }).click();
  await picture(page, await saving);
  await bar.getByRole('button', { name: 'Voltar ao menu' }).click();
  await expect(slider).toBeVisible();
  expect(await game(page, (g) => g.replay())).toEqual(paused);
  // Dos Ajustes, onde a câmera é a da garagem, a foto parte da câmera do jogo
  await page.getByRole('tab', { name: 'Ajustes' }).click();
  await expect.poll(() => page.evaluate('globalThis.__jogo.garagem()')).toBe(true);
  await page.keyboard.press('f');
  await expect(bar).toBeVisible();
  expect(await page.evaluate('globalThis.__jogo.garagem()')).toBe(false);
  await page.keyboard.press('f');
  await expect(page.getByRole('tab', { name: 'Ajustes' })).toHaveAttribute('aria-selected', 'true');
  expect(problems).toEqual([]);
});

test('no Farol, vento, público e mar param na foto e voltam a andar depois dela', async ({ page }) => {
  const place = { mode: 'livre', area: 'volta-do-farol-velho', weather: 'seco' };
  const problems = await drive(page, undefined, { place });
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Modos' }).click();
  await page.keyboard.press('f');
  const shoot = async (): Promise<string> => {
    const saving = page.waitForEvent('download');
    await page.keyboard.press('g');
    const d = await saving;
    await expect(page.locator('.photo-result img')).toBeVisible();
    return readFileSync(await d.path()).toString('base64');
  };
  const first = await shoot();
  await page.waitForTimeout(700);
  expect((await shoot()) === first).toBe(true);
  // O carro e a câmera são os mesmos: só o que se move sozinho pode mudar
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'Modos' })).toBeVisible();
  await page.waitForTimeout(700);
  await page.keyboard.press('f');
  expect((await shoot()) === first).toBe(false);
  expect(problems).toEqual([]);
});

test('a foto de uma tela pequena é desenhada grande, e não esticada', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await drive(page, '');
  await page.keyboard.press('f');
  const saving = page.waitForEvent('download');
  await page.keyboard.press('g');
  const data = readFileSync(await (await saving).path()).toString('base64');
  const { size, sharp, stretched } = await page.evaluate(async (b64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    const { width: w, height: h } = image;
    const paint = (from: CanvasImageSource, cw: number, ch: number): HTMLCanvasElement => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [cw, ch];
      canvas.getContext('2d')!.drawImage(from, 0, 0, cw, ch);
      return canvas;
    };
    /** Contornos nítidos: vizinhos de cor bem diferente. */
    const edges = (c: HTMLCanvasElement): number => {
      const { data: px } = c.getContext('2d')!.getImageData(0, 0, w, h);
      let n = 0;
      for (let i = 4; i < px.length; i += 4) if (Math.abs(px[i] - px[i - 4]) > 50) n++;
      return n;
    };
    return {
      size: [w, h],
      sharp: edges(paint(image, w, h)),
      stretched: edges(paint(paint(image, 320, 180), w, h)),
    };
  }, data);
  expect(size).toEqual([2560, 1440]);
  expect(sharp).toBeGreaterThan(1000);
  expect(sharp).toBeGreaterThan(stretched * 5);
});

test.describe('celular', () => {
  const phone = devices['iPhone 14'];
  test.use({
    viewport: phone.viewport,
    userAgent: phone.userAgent,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  test('modo foto por toque: um dedo gira, dois levam a câmera, e a barra cabe em qualquer tela', async ({
    page,
  }) => {
    const problems = await drive(page);
    await page.getByRole('button', { name: 'Foto' }).tap();
    const bar = page.getByRole('group', { name: 'Modo foto' });
    await expect(bar).toBeVisible();
    await expect(page.locator('#touch')).toBeHidden();
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [750, 342],
      [390, 664],
    ]) {
      await page.setViewportSize({ width, height });
      const box = (await bar.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(box.height, `${width}×${height}`).toBeLessThan(height * 0.45);
      for (const b of await bar.getByRole('button').all())
        expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(43);
    }

    const cdp = await page.context().newCDPSession(page);
    const touch = async (type: string, ...points: [number, number][]): Promise<void> =>
      void (await cdp.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      }));
    const start = await at(page);
    await touch('touchStart', [150, 200]);
    await touch('touchMove', [200, 200]);
    await touch('touchEnd');
    expect(await at(page)).toEqual(start);
    // A explicação some depois do primeiro movimento
    await expect(bar.getByText('Um dedo gira')).toBeHidden();
    await touch('touchStart', [150, 200], [250, 200]);
    await touch('touchMove', [150, 300], [250, 300]);
    await touch('touchEnd');
    await expect.poll(async () => (await at(page))[1]).toBeGreaterThan(start[1] + 0.3);

    await bar.getByRole('button', { name: 'Esconder' }).tap();
    await expect(bar).toBeHidden();
    await page.touchscreen.tap(200, 200);
    await expect(bar).toBeVisible();
    await bar.getByRole('button', { name: 'Sair' }).tap();
    await expect(page.locator('#touch')).toBeVisible();
    expect(problems).toEqual([]);
  });
});
