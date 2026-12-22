import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

for (const [name, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`axe sem violações no ${name}, com tudo aberto e depois das interações`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const initial = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(initial.violations).toEqual([]);

    await page.getByRole('button', { name: 'Reforçar regra de negócio' }).click();
    await page.getByRole('button', { name: 'Executar com o provedor fora do ar' }).click();
    await page.getByText('As partes do sistema e os eventos, em texto').click();
    await page.locator('#votacao summary').click();
    await expect(page.locator('flow-saga .caption')).toContainText('foram desfeitas');
    const after = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(after.violations).toEqual([]);
  });
}

test('axe sem violações em inglês e no impasse das travas', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Advance the charge' }).dblclick();
  await page.getByRole('button', { name: 'Advance the refund' }).click();
  await page.getByRole('button', { name: 'Start over' }).last().click();
  for (const name of ['charge', 'refund', 'charge', 'refund']) {
    await page.getByRole('button', { name: `Advance the ${name}` }).click();
  }
  await expect(page.locator('flow-locks')).toHaveAttribute('data-jam', 'true');
  await page.getByLabel('Cloud is down').check();
  await page.getByRole('button', { name: 'Peak' }).click();
  await page.getByRole('button', { name: 'Got stuck' }).click();
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations).toEqual([]);
});

test('axe sem violações na página 404', async ({ page }) => {
  await page.goto('/nao-existe');
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations).toEqual([]);
});
