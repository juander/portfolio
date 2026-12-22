import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [360, 390, 768, 900, 1024, 1200, 1280, 1440];

const collectErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
};

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const scrollThrough = async (page: Page) => {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 1200) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(40);
  }
};

test('carrega sem erros sob a CSP de produção', async ({ page, request }) => {
  const headers = await (await request.get('/_headers')).text();
  const policy = /Content-Security-Policy: (.+)/.exec(headers)?.[1];
  expect(policy).toBeTruthy();
  expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  await page.route('/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': policy! },
    });
  });
  const errors = collectErrors(page);
  await page.goto('/');
  await scrollThrough(page);
  await page.getByRole('button', { name: 'Reforçar código' }).click();
  await expect(page.locator('flow-bench .result')).toContainText('continua em 4');
  expect(errors).toEqual([]);
});

for (const width of WIDTHS) {
  test(`sem rolagem horizontal em ${width}px, com os projetos abertos`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    expect(await noOverflow(page)).toBe(true);
    for (const summary of await page.locator('.others summary').all()) {
      await summary.click();
      expect(await noOverflow(page)).toBe(true);
    }
  });
}

test('a navegação leva a cada seção', async ({ page }) => {
  await page.goto('/');
  const links = page.getByRole('navigation').getByRole('link');
  expect(await links.count()).toBeGreaterThan(4);
  for (const link of await links.all()) {
    await link.click();
    const id = (await link.getAttribute('href'))!.slice(1);
    await expect(page.locator(`#${id}`)).toBeInViewport();
    await expect
      .poll(() => page.locator(`#${id}`).evaluate((section) => Math.abs(section.getBoundingClientRect().top)))
      .toBeLessThan(400);
  }
});

test('links internos apontam para algo que existe', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page
    .locator('a[href^="#"], a[href^="/"], link[href^="/"]')
    .evaluateAll((elements) => elements.map((element) => element.getAttribute('href')!));
  for (const href of new Set(hrefs)) {
    if (href.startsWith('#')) await expect(page.locator(href)).toHaveCount(1);
    else expect((await request.get(href)).status(), href).toBe(200);
  }
  for (const path of ['/robots.txt', '/sitemap.xml', '/og.png', '/no-js.css']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('endereço inexistente recebe a página 404', async ({ page }) => {
  const response = await page.goto('/nao-existe');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta página não existe.');
  await expect(page.getByRole('link', { name: 'Ir para a página inicial' })).toBeVisible();
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('o conteúdo e o estado inicial das demonstrações continuam na página', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Juan Paes');
    await expect(page.locator('.letter')).toHaveCount(8);
    await expect(page.locator('.still.for-wide')).toBeVisible();
    await expect(page.locator('flow-bench .result')).toContainText('O trabalho para na regra de negócio');
    await expect(page.locator('flow-strangler .caption')).toContainText('3 de 8 partes migradas');
    await expect(page.locator('flow-saga li')).toHaveCount(4);
    await expect(page.locator('flow-webhook li')).toHaveCount(4);
    await expect(page.locator('flow-topology .description')).toBeVisible();
    await page.locator('#redis summary').click();
    await expect(page.locator('#redis h4').first()).toBeVisible();
    for (const control of await page.locator('[data-js]').all()) await expect(control).toBeHidden();
  });
});

test('copia o e-mail e avisa', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copiar e-mail' }).click();
  await expect(page.getByRole('button', { name: 'E-mail copiado' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('juan.henrique.paes@gmail.com');
  await expect(page.getByRole('button', { name: 'Copiar e-mail' })).toBeVisible();
});
