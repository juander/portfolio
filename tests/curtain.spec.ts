import { expect, test, type Page } from '@playwright/test';

test.beforeEach(({ page }) => page.goto('/'));

const tab = (page: Page) => page.locator('flow-curtain .tab');
const opening = (page: Page) => page.locator('#conteudo > section').first();
const height = (page: Page) => opening(page).evaluate((section) => section.getBoundingClientRect().height);
const clipPath = (page: Page) =>
  page.locator('flow-curtain .under').evaluate((under) => (under as HTMLElement).style.clipPath);
/** O que está por cima no nome do arquivo, na aba do editor, é o próprio editor? */
const codeShows = (page: Page) =>
  page.locator('flow-curtain .tabs span').evaluate((name) => {
    const { left, top, width, height } = name.getBoundingClientRect();
    return name.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });

async function pull(page: Page, dx: number, dy: number): Promise<void> {
  const box = (await tab(page).boundingBox())!;
  const from = { x: box.x + box.width - 20, y: box.y + 20 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
  await page.mouse.up();
}

test('arrastar a ponta abre e fecha, sem mudar a altura da abertura', async ({ page }) => {
  const before = await height(page);
  await expect(tab(page)).toHaveAttribute('aria-expanded', 'false');
  expect(await codeShows(page)).toBe(false);

  await pull(page, -600, 420);
  await expect(tab(page)).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => codeShows(page)).toBe(true);
  expect(await height(page)).toBe(before);

  await page.waitForTimeout(900);
  const box = (await tab(page).boundingBox())!;
  await page.mouse.move(box.x + box.width - 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(1435, box.y - 40, { steps: 12 });
  await page.mouse.up();
  await expect(tab(page)).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => codeShows(page)).toBe(false);
});

test('um puxão curto volta sozinho', async ({ page }) => {
  const rest = await clipPath(page);
  await pull(page, -40, 30);
  await expect(tab(page)).toHaveAttribute('aria-expanded', 'false');
  await page.mouse.move(5, 5);
  await expect.poll(() => clipPath(page)).toBe(rest);
});

test('fechada, a cortina não atrapalha as letras', async ({ page }) => {
  const letter = page.locator('.letter').nth(6);
  await letter.hover();
  await expect
    .poll(() => letter.evaluate((element) => parseFloat(getComputedStyle(element).fontStretch)))
    .toBeGreaterThan(120);
  await expect(tab(page)).toHaveAttribute('aria-expanded', 'false');
});

test('abre e fecha pelo teclado; o código só é lido quando aberto', async ({ page }) => {
  const code = page.locator('flow-curtain .under');
  await expect(code).toHaveAttribute('inert');
  await tab(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Fechar o código' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(code).not.toHaveAttribute('inert');
  await expect(page.locator('flow-curtain code:visible')).toContainText("'FitCore'");
  await page.keyboard.press('Escape');
  await expect(code).toHaveAttribute('inert');

  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  // Chegar ao controle do nome pelo teclado fecha a cortina.
  await expect(tab(page)).toHaveAttribute('aria-expanded', 'false');
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  for (const path of ['/', '/en/']) {
    test(`o editor cabe inteiro em ${viewport.width}x${viewport.height}, em ${path}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await tab(page).click();
      const overflow = await page
        .locator('flow-curtain .under')
        .evaluate((under) => [
          under.scrollHeight - under.clientHeight,
          under.scrollWidth - under.clientWidth,
        ]);
      expect(overflow).toEqual([0, 0]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
}

test.describe('no toque', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('tocar abre, e só a ponta segura o gesto de rolagem', async ({ page }) => {
    const action = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((element) => getComputedStyle(element).touchAction);
    expect(await action('flow-curtain .tab')).toBe('none');
    for (const selector of ['flow-curtain', 'flow-curtain .cloth', 'flow-curtain .flap']) {
      expect(await action(selector)).toBe('auto');
    }
    await tab(page).tap();
    await expect(tab(page)).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => codeShows(page)).toBe(true);
  });
});

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('abre direto', async ({ page }) => {
    await tab(page).click();
    const open = await clipPath(page);
    await page.waitForTimeout(200);
    expect(await clipPath(page)).toBe(open);
    expect(await codeShows(page)).toBe(true);
  });
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a ponta não aparece e o nome começa logo abaixo do cabeçalho', async ({ page }) => {
    await expect(tab(page)).toBeHidden();
    await expect(page.locator('flow-curtain .under')).toBeHidden();
    await expect(page.locator('flow-curtain .hem')).toBeHidden();
    await expect(page.locator('flow-name')).toBeVisible();
  });
});
