import { expect, test } from '@playwright/test';

test('AFTERGRIP abre com fontes locais e ações acessíveis em retrato e paisagem', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await page.addInitScript(() =>
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({ options: { quality: 'baixo', backend: 'webgl' } }),
    ),
  );
  await page.goto('/?w=160&h=90&sempausa');
  await expect(page.locator('#start')).toBeVisible({ timeout: 90000 });
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await expect(page).toHaveTitle('AFTERGRIP · Porto Jaçuí');
  await expect(page.locator('.start-art')).toContainText('GRIP ENDS. SKILL BEGINS.');
  await expect(page.locator('.venue')).toHaveText('Porto Jaçuí');
  await expect(page.locator('.notice')).toContainText('Nunca em via pública');
  await expect(page.getByRole('link', { name: /Créditos/ })).toHaveAttribute('href', /creditos\.html$/);
  await expect(page.getByRole('link', { name: /feedback/ })).toHaveAttribute('href', /playtest\.md$/);
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', /brand\/assets\/favicon\.svg$/);
  const logo = page.getByRole('img', { name: 'AFTERGRIP' });
  await expect.poll(() => logo.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((f) => f.status === 'loaded')
      .map((f) => f.family.replace(/["']/g, ''));
  });
  expect(loaded).toEqual(expect.arrayContaining(['Barlow Condensed', 'Inter', 'IBM Plex Mono']));
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [320, 568],
    [667, 330],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const out = await page
      .locator('.start,.start-panel,.start-art,.start button,.playtest-links')
      .evaluateAll((els) =>
        els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
      );
    expect(out, width + '×' + height).toEqual([]);
    for (const button of await page.locator('.start button').all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    }
    await expect(page.locator('#start')).toBeInViewport({ ratio: 0.99 });
    await page.screenshot({ path: 'test-results/aftergrip-' + width + '.png' });
  }
});
