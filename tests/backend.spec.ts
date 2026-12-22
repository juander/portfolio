import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('vagas: reservar pelo teclado move as tarefas e muda a espera', async ({ page }) => {
  const lanes = page.locator('flow-lanes');
  const slider = lanes.getByRole('slider', { name: 'Vagas só para tarefas curtas' });
  await expect(lanes.locator('.caption')).toContainText('esperam 44 s em média');
  await slider.focus();
  await page.keyboard.press('End');
  await expect(lanes.locator('.caption')).toContainText('termina em 160 s');
  await expect(slider).toHaveAttribute('aria-valuetext', /160 s/);
  await expect(lanes.locator('.slot[data-reserved="true"]')).toHaveCount(3);

  // O desenho confirma a frase: nenhuma pesada numa vaga reservada, e nada sai da cena.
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

test('excedente: com a nuvem fora, o circuito abre, espera e volta sozinho', async ({ page }) => {
  const overflow = page.locator('flow-overflow');
  const caption = overflow.locator('.caption');
  const peak = overflow.getByRole('button', { name: 'Pico' });
  const calm = overflow.getByRole('button', { name: 'Calmaria' });
  await overflow.getByLabel('Nuvem fora do ar').check();
  await peak.click();
  await expect(caption).toHaveText(
    'A nuvem falhou duas vezes e o circuito abriu. 4 pedidos esperam vaga na máquina local.',
  );
  await expect(overflow).toHaveAttribute('data-open', 'true');
  await expect(overflow.locator('[data-state="failed"]')).toHaveCount(2);

  await overflow.getByLabel('Nuvem fora do ar').uncheck();
  await peak.click();
  await expect(caption).toContainText('ninguém perde tempo tentando a nuvem');
  await expect(overflow.locator('[data-row="waiting"] [data-state="busy"]')).toHaveCount(8);
  await calm.click();
  await calm.click();
  await expect(overflow).toHaveAttribute('data-open', 'false');
  await expect(caption).toContainText('na nuvem');
});

test('locks: em ordem invertida dá deadlock; começando os dois pela conta, terminam', async ({ page }) => {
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

test('vigia: avisa no silêncio e tolera uma falha isolada', async ({ page }) => {
  const watch = page.locator('flow-watch');
  const night = (name: string) => watch.getByRole('button', { name }).click();
  const says = async (alert: string, watcher: string) => {
    await expect(watch.locator('[data-alert]')).toHaveText(alert);
    await expect(watch.locator('[data-watcher]')).toHaveText(watcher);
  };
  await says('Calado.', 'Avisa: não rodou.');
  await night('Falhou em parte');
  await says('Calado.', 'Espera mais uma noite: pode ser passageiro.');
  await night('Falhou em parte');
  await says('Calado.', 'Avisa: a mesma falha em duas noites seguidas.');
  await night('Deu erro');
  await says('Avisa: terminou com erro.', 'Avisa: terminou com erro.');
  await expect(watch.getByRole('listitem')).toHaveCount(7);
  await expect(watch.getByRole('listitem').last()).toHaveText('Deu erro');
});

test('a página não fala mais da monitoria e traz IA antes de projetos', async ({ page }) => {
  await expect(page.getByRole('heading', { name: /Monitor/ })).toHaveCount(0);
  const order = await page.locator('header nav a[href^="#"]').allTextContents();
  expect(order.map((label) => label.trim())).toEqual([
    'Método',
    'Trabalho',
    'IA e agentes',
    'Projetos',
    'Fundamentos',
    'Contato',
  ]);
});
