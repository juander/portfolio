import { expect, test } from '@playwright/test';
import { PAGES_PT } from './site';

test('vagas: sem reserva a sua tarefa espera as longas; com a vaga guardada, entra antes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/casos/lanes/');
  const lanes = page.locator('flow-lanes');
  const caption = lanes.locator('.caption');
  const run = lanes.getByRole('button', { name: 'Entrar na fila' });
  const check = lanes.getByLabel('Guardar vaga só para as curtas');
  const slider = lanes.getByRole('slider', { name: 'Vagas só para tarefas curtas' });
  const cells = (side: string) => lanes.locator(`td[data-column="${side}"]`);
  const height = () => lanes.evaluate((root) => root.getBoundingClientRect().height);
  await expect(lanes).not.toContainText('bulkhead');
  await expect(slider).toBeHidden();
  const before = await height();

  await run.focus();
  await page.keyboard.press('Enter');
  await expect(caption).toContainText('Você esperou 60 s', { timeout: 15_000 });
  await expect(cells('single')).toHaveText(['60 s', '60 s']);
  await expect(cells('split')).toHaveText(['–', '–']);
  expect(await height()).toBe(before);

  await check.check();
  await expect(caption).not.toContainText('bulkhead');
  await run.click();
  await expect(caption).toContainText('bulkhead', { timeout: 15_000 });
  await expect(cells('single')).toHaveText(['60 s', '60 s']);
  await expect(cells('split')).toHaveText(['12 s', '90 s']);
  await expect(lanes.locator('.hook')).toBeVisible();

  // O ajuste não sai do lugar nem some enquanto é usado, nem em zero.
  await slider.focus();
  const place = () => slider.evaluate((input) => input.getBoundingClientRect().top + window.scrollY);
  const top = await place();
  await page.keyboard.press('Home');
  await expect(slider).toBeVisible();
  await expect(slider).toBeFocused();
  expect(await place()).toBe(top);
  await page.keyboard.press('End');
  await expect(cells('split')).toHaveText(['4 s', '120 s']);
  await expect(slider).toHaveAttribute('aria-valuetext', '2 de 4');
  await expect(lanes.locator('.slot[data-reserved="true"]')).toHaveCount(2);
  expect(await place()).toBe(top);

  // O desenho confirma a frase: nenhuma longa numa vaga guardada, e nada sai da cena.
  const wrong = () =>
    lanes.evaluate((root) => {
      const reserved = [...root.querySelectorAll('.slot[data-reserved="true"]')].map((s) =>
        s.getBoundingClientRect(),
      );
      const scene = root.querySelector('.scene')!.getBoundingClientRect();
      return [...root.querySelectorAll('.task')].filter((task) => {
        const box = task.getBoundingClientRect();
        const inReserved = reserved.some(({ top }) => Math.abs(top - box.top) < 2);
        const heavy = task.getAttribute('data-kind') === 'heavy';
        return (heavy && inReserved) || box.right > scene.right + 1 || box.bottom > scene.bottom + 1;
      }).length;
    });
  await expect.poll(wrong).toBe(0);
});

test('vagas: com o movimento pausado, o clique já mostra o fim', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/casos/lanes/');
  const lanes = page.locator('flow-lanes');
  await lanes.getByRole('button', { name: 'Entrar na fila' }).click();
  await expect(lanes.locator('td[data-column="single"]').first()).toHaveText('60 s', { timeout: 500 });
});

test('excedente: a nuvem cai, o circuit breaker poupa a espera e um pedido testa a volta', async ({
  page,
}) => {
  await page.goto('/casos/overflow/');
  const overflow = page.locator('flow-overflow');
  const caption = overflow.locator('.caption');
  const run = overflow.getByRole('button', { name: 'Derrubar a nuvem no pico' });
  const back = overflow.getByRole('button', { name: 'Dois minutos depois, a nuvem volta' });
  await expect(overflow).not.toContainText('circuit breaker');
  await expect(back).toBeDisabled();
  const height = () => overflow.evaluate((root) => root.getBoundingClientRect().height);
  const before = await height();

  await run.focus();
  await page.keyboard.press('Enter');
  await expect(caption).toContainText('esperaram à toa', { timeout: 15_000 });
  await expect(overflow.locator('li[data-state="failed"]')).toHaveCount(6);
  await expect(overflow.locator('.balance')).toHaveText('Esperando a nuvem fora do ar: 60 s.');
  await expect(back).toBeDisabled();
  expect(await height()).toBe(before);

  await overflow.getByLabel('Parar de tentar depois de duas falhas').check();
  await run.click();
  await expect(caption).toContainText('circuit breaker', { timeout: 10_000 });
  await expect(overflow.locator('li[data-state="skipped"]')).toHaveCount(4);
  await expect(overflow.locator('.balance')).toContainText('20 s. Sem parar de tentar: 60 s.');
  await expect(overflow.locator('.hook')).toBeHidden();
  expect(await height()).toBe(before);

  await back.click();
  await expect(overflow).toHaveAttribute('data-cloud', 'half');
  await expect(overflow.locator('li[data-state="testing"]')).toHaveCount(1);
  await expect(caption).toContainText('half-open');
  await expect(overflow.locator('li[data-state="cloud"]')).toHaveCount(6);
  await expect(overflow.locator('.hook')).toBeVisible();
});

test('excedente: com o movimento pausado, o clique já mostra o fim', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/casos/overflow/');
  const overflow = page.locator('flow-overflow');
  await overflow.getByRole('button', { name: 'Derrubar a nuvem no pico' }).click();
  await expect(overflow.locator('li[data-state="failed"]')).toHaveCount(6, { timeout: 500 });
});

test('locks: em ordem invertida dá deadlock; começando os dois pela conta, terminam', async ({ page }) => {
  await page.goto('/casos/locks/');
  const locks = page.locator('flow-locks');
  const run = locks.getByRole('button', { name: 'Rodar os dois juntos' });
  await expect(locks).not.toContainText('lock ordering');
  await run.focus();
  await page.keyboard.press('Enter');
  await expect(locks.locator('.caption')).toContainText('Deadlock');
  await expect(locks).toHaveAttribute('data-jam', 'true');
  await expect(locks.locator('td[data-cell="waiting"]')).toHaveCount(2);
  await expect(locks.locator('.hook')).toBeHidden();

  await locks.getByLabel('O estorno também começa pela conta').check();
  await expect(locks).toHaveAttribute('data-jam', 'false');
  await run.click();
  await expect(locks.locator('.caption')).toContainText('lock ordering');
  await expect(locks.locator('.hook')).toBeVisible();
});

test('vigia: sem ele o silêncio soma; com ele a mesma noite é avisada', async ({ page }) => {
  await page.goto('/ia/');
  const watch = page.locator('flow-watch');
  const night = (name: string) => watch.getByRole('button', { name, exact: true }).press('Enter');
  const caption = watch.locator('.caption');
  const without = watch.locator('[data-worst="without"]');
  const withIt = watch.locator('[data-worst="with"]');
  const hook = watch.locator('.hook');

  await night('Não rodou');
  await expect(caption).toHaveText('Amanheceu e ninguém foi avisado. 1 noite de falha sem ninguém saber.');
  await night('Travou no meio');
  await expect(without).toHaveText('2');
  await night('Rodou');
  await expect(caption).toHaveText('Rodou. Mas 2 noites de falha continuam sem ninguém saber.');
  await night('Deu erro');
  await expect(caption).toHaveText('O alerta de erro avisou: a rotina terminou com erro.');
  await expect(withIt).toHaveText('–');
  await expect(hook).toBeHidden();

  await watch.getByRole('checkbox', { name: /vigia/ }).check();
  await expect(caption).toHaveText('Vigia ligado. Agora escolha uma noite ruim.');
  await night('Falhou em parte');
  await expect(caption).toHaveText('O vigia espera mais uma noite: uma falha parcial pode ser passageira.');
  await night('Falhou em parte');
  await expect(caption).toHaveText('E-mail para a equipe: a mesma falha em duas noites seguidas.');
  await expect(hook).toBeHidden();
  await night('Não rodou');
  await expect(caption).toHaveText(
    'E-mail para a equipe: a rotina não rodou. Avisar pelo sinal que não veio é um dead man’s switch.',
  );
  await expect(hook).toHaveText('E quem avisa quando o vigia não roda?');
  await expect(without).toHaveText('2');
  await expect(withIt).toHaveText('1');
  await expect(watch.getByRole('listitem')).toHaveCount(7);
  await expect(watch.getByRole('listitem').last()).toContainText('Não rodou: a equipe foi avisada');
});

test('a página não fala mais da monitoria', async ({ page }) => {
  for (const path of PAGES_PT) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: /Monitor/ })).toHaveCount(0);
  }
});
