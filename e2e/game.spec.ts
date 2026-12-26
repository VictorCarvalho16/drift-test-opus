import { expect, test, type Page } from '@playwright/test';

interface Game {
  estado(): { time: number; speed: number; driftAngle: number; position: { x: number; z: number } };
  ajuste(): { powerCv: number; diff: string };
  erros: string[];
  problemas: string[];
}
const URL = '/?w=320&h=180';
const game = <T>(page: Page, f: (g: Game) => T): Promise<T> =>
  page.evaluate(`(${f.toString()})(globalThis.__jogo)`);

/** Abre em WebGL 2 e qualidade baixa, que o ambiente sem placa de vídeo aguenta. */
async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => {
    const key = 'porto-jacui.v1';
    if (localStorage.getItem(key)) return;
    localStorage.setItem(
      key,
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
    );
  });
  await page.goto(URL);
  await expect(page.getByRole('heading', { name: 'Antes de começar' })).toBeVisible({ timeout: 60_000 });
  return problems;
}
const start = (page: Page): Promise<void> =>
  page.getByRole('button', { name: 'Entendi, vamos dirigir' }).click();
const until = (page: Page, seconds: number): Promise<unknown> =>
  page.waitForFunction((t) => (globalThis as unknown as { __jogo: Game }).__jogo.estado().time > t, seconds, {
    timeout: 60_000,
  });

test('mostra o aviso, dirige, entra em drift e volta à largada', async ({ page }) => {
  const problems = await open(page);
  await page.keyboard.down('w');
  expect(await game(page, (g) => g.estado().speed)).toBeLessThan(0.1);
  await page.keyboard.up('w');
  await start(page);
  await page.keyboard.down('w');
  await until(page, 2.6);
  expect(await game(page, (g) => g.estado().speed)).toBeGreaterThan(10);
  await page.keyboard.up('w');
  await page.keyboard.down('a');
  await page.keyboard.down('Space');
  await until(page, 3.2);
  await page.keyboard.up('Space');
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => (globalThis as unknown as { __jogo: Game }).__jogo.estado().driftAngle > 0.35,
    null,
    { timeout: 40_000 },
  );
  await expect(page.locator('[data-id=verdict]')).toHaveText('Ângulo bom');
  await page.keyboard.up('w');
  await page.keyboard.up('a');
  await page.keyboard.press('r');
  await page.waitForFunction(() => (globalThis as unknown as { __jogo: Game }).__jogo.estado().time < 2);
  expect(problems).toEqual([]);
  expect(await game(page, (g) => [...g.erros, ...g.problemas])).toEqual([]);
});

test('muda os três ajustes, aplica, e tudo continua lá depois de recarregar', async ({ page }) => {
  const problems = await open(page);
  await start(page);
  await page.keyboard.press('o');
  const apply = page.getByRole('button', { name: 'Aplicar e ir à largada' });
  await expect(apply).toBeDisabled();
  await page.getByRole('button', { name: 'Avançado' }).click();
  await page.getByRole('button', { name: /^Potência/ }).click();
  await page.getByRole('slider', { name: 'Potência' }).fill('420');
  await page.getByRole('button', { name: /^Diferencial/ }).click();
  await page.getByRole('radio', { name: /Soldado/ }).click();
  await page.getByRole('button', { name: 'Direção' }).click();
  await page.getByRole('button', { name: /^Camber dianteiro/ }).click();
  await page.getByRole('slider', { name: 'Camber dianteiro' }).fill('-6');
  await expect(page.getByText('Você mudou 3 itens.')).toBeVisible();
  await apply.click();
  await expect(page.locator('[data-id=setup]')).toHaveText('420 cv · camber −6,0° · Soldado');
  expect(await game(page, (g) => g.ajuste().powerCv)).toBe(420);
  await page.reload();
  await start(page);
  await expect(page.locator('[data-id=setup]')).toHaveText('420 cv · camber −6,0° · Soldado');
  await page.keyboard.press('o');
  await page.getByRole('button', { name: /Trocar pelo anterior/ }).click();
  await expect(page.locator('[data-id=setup]')).toHaveText('270 cv · camber −4,0° · Autoblocante (LSD)');
  expect(problems).toEqual([]);
});

test('ajudas: níveis e chaves individuais, com aviso no Laboratório', async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.press('Escape');
  await expect(page.getByText('As ajudas podem esconder parte do efeito.')).toBeVisible();
  await page.getByRole('tab', { name: 'Ajudas' }).click();
  await page.getByRole('radio', { name: /Simulação/ }).click();
  await expect(page.getByRole('checkbox', { name: /Contraesterço/ })).not.toBeChecked();
  await page.getByRole('checkbox', { name: /ABS/ }).check();
  await expect(page.getByRole('radio', { name: /Simulação/ })).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('tab', { name: 'Ajustes' }).click();
  await expect(page.getByText('As ajudas podem esconder parte do efeito.')).toBeHidden();
  await page.getByRole('button', { name: 'Dirigir' }).click();
  await expect(page.locator('#menu')).toBeHidden();
});

test('dados salvos corrompidos não impedem o jogo de abrir', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'porto-jacui.v1',
      '{"setup":{"schema":1,"params":{"powerCv":"<script>"}},"options":{"backend":"webgl"}}',
    ),
  );
  await page.goto(URL);
  await expect(page.getByRole('button', { name: 'Entendi, vamos dirigir' })).toBeVisible({ timeout: 60_000 });
  expect(await game(page, (g) => g.ajuste().powerCv)).toBe(270);
});

test('medidor percorre as seis configurações e marca como inválido o que não rodou como pedido', async ({
  page,
}) => {
  // Abre o jogo seis vezes, e sem placa de vídeo cada abertura leva mais de 10 s
  test.setTimeout(170_000);
  await page.goto('/?bench=0&escala=0.03&w=160&h=90');
  await expect(page.locator('#bench-result')).toBeVisible({ timeout: 150_000 });
  const results = await page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem('porto-jacui.bench')!) as {
        valido: boolean;
        backend: string;
        pedido: string;
        quadros: number;
      }[],
  );
  expect(results.map((r) => r.pedido)).toEqual([
    'webgpu alto',
    'webgpu medio',
    'webgpu baixo',
    'webgl alto',
    'webgpu alto farol seco',
    'webgpu alto farol molhado',
  ]);
  for (const r of results) {
    expect(r.quadros).toBeGreaterThan(0);
    if (r.backend !== r.pedido.split(' ')[0]) expect(r.valido).toBe(false);
  }
});
