import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { PAGES } from './site';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

/** O contraste vale para o que fica na tela: espera as transições terminarem. */
const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished.catch(() => null)),
    ),
  );

const violations = async (page: Page) => {
  await settled(page);
  return (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;
};

for (const [name, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  for (const path of PAGES) {
    test(`axe sem violações no ${name} em ${path}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await page
        .locator('details')
        .evaluateAll((all) => all.forEach((item) => ((item as HTMLDetailsElement).open = true)));
      expect(await violations(page)).toEqual([]);
    });
  }

  test(`axe sem violações no ${name}, depois das interações`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByRole('button', { name: 'Conversar com quem opera' }).click();
    expect(await violations(page)).toEqual([]);

    await page.goto('/casos/saga/');
    await page.getByLabel('Compensar se a IA falhar').check();
    await page.getByRole('button', { name: 'Pedir com a IA fora do ar' }).click();
    await expect(page.locator('flow-saga .caption')).toContainText('Isso é uma Saga');
    expect(await violations(page)).toEqual([]);
  });
}

test('axe sem violações em inglês, com as demonstrações usadas e no impasse das travas', async ({ page }) => {
  await page.goto('/en/cases/locks/');
  await page.getByRole('button', { name: 'Run both at once' }).click();
  await expect(page.locator('flow-locks')).toHaveAttribute('data-jam', 'true');
  expect(await violations(page)).toEqual([]);
  await page.goto('/en/cases/webhook/');
  await page.getByRole('button', { name: 'Repeat the notice' }).click();
  await expect(page.locator('flow-webhook .caption')).toHaveText('You paid once and got it twice.');
  expect(await violations(page)).toEqual([]);
  await page.goto('/en/cases/overflow/');
  await page.getByRole('button', { name: 'Take the cloud down' }).click();
  await expect(page.locator('flow-overflow .caption')).toContainText('dead cloud', { timeout: 15_000 });
  expect(await violations(page)).toEqual([]);
  await page.goto('/en/ai/');
  await page.getByRole('button', { name: 'Got stuck' }).click();
  expect(await violations(page)).toEqual([]);
});

test('axe sem violações na página 404', async ({ page }) => {
  await page.goto('/nao-existe');
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations).toEqual([]);
});
