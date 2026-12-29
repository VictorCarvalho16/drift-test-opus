import { expect, test } from '@playwright/test';

test('embreagem no painel acompanha tecla remapeada, freio de mão e botão analógico do controle', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => {
    localStorage.setItem(
      'porto-jacui.v1',
      JSON.stringify({
        bindings: { clutch: ['KeyI'] },
        options: { quality: 'baixo', backend: 'webgl', volume: 0.6, calm: false, hudScale: 100 },
      }),
    );
    const pad = {
      id: 'Controle com embreagem analógica',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  await page.goto('/?w=160&h=90&sempausa');
  await page.locator('#start').click({ timeout: 90000 });
  const key = page.locator('#hud [data-id=clutchkey]');
  const value = page.locator('#hud [data-id=clutchvalue]');
  const level = page.locator('#hud [data-id=clutch]');
  await expect(key).toHaveText('I');
  await expect(value).toHaveText('0%');
  await page.keyboard.down('i');
  await expect(value).toHaveText('100%');
  await page.keyboard.down('Space');
  await expect(page.locator('#hud [data-id=hand]')).toHaveAttribute('style', /width: 100%/);
  await expect(value).toHaveText('100%');
  await page.keyboard.up('i');
  await expect(value).toHaveText('Auto 100%');
  await page.keyboard.up('Space');
  await expect(value).toHaveText('0%');
  const pedal = (amount: number) =>
    page.evaluate((v) => {
      Object.assign(navigator.getGamepads()[0]!.buttons[4], { value: v, pressed: v > 0.5, touched: v > 0 });
    }, amount);
  await pedal(0.35);
  await expect(key).toHaveText('LB/L1');
  await expect(value).toHaveText('35%');
  await expect(level).toHaveAttribute('style', /width: 35%/);
  await pedal(0);
  await expect(value).toHaveText('0%');
  await expect(level).toHaveAttribute('style', /width: 0%/);
});
