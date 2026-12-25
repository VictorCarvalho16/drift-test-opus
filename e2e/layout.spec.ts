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
        options: { quality: 'baixo', backend: 'webgl', volume: 0.6, calm: false, hudScale: 100 },
      }),
    ),
  );
  await page.goto('/?w=320&h=180&sempausa');
  await page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click({ timeout: 60_000 });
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
    await page.screenshot({ path: `test-results/painel-${width}.png` });
  }
});
