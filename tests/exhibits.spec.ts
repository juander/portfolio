import { expect, test, type Locator } from '@playwright/test';
import { ADVANCES } from '../src/exhibits/letters/model';

/** Impressão do canvas: muda se, e só se, o desenho mudou. */
const drawing = (canvas: Locator) => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());

const isMoving = async (canvas: Locator) => {
  const before = await drawing(canvas);
  await canvas.page().waitForTimeout(250);
  return before !== (await drawing(canvas));
};

test.beforeEach(({ page }) => page.goto('/'));

test('nome: a letra sob o ponteiro alarga, as outras cedem e a linha não muda de largura', async ({
  page,
}) => {
  const letters = page.locator('.letter');
  const widths = () =>
    letters.evaluateAll((all) => all.map((letter) => parseFloat(getComputedStyle(letter).fontStretch)));
  const total = () =>
    letters.evaluateAll((all) => all.reduce((sum, letter) => sum + letter.getBoundingClientRect().width, 0));

  const [restWidths, restTotal] = [await widths(), await total()];
  await letters.nth(1).hover();
  await expect.poll(async () => (await widths())[1]).toBeGreaterThan(120);
  await expect(page.locator('.jam [data-jam]')).not.toHaveText('no “u”');
  expect(Math.abs((await total()) - restTotal)).toBeLessThan(restTotal * 0.005);

  await page.mouse.move(5, 5);
  await expect.poll(async () => Math.abs((await widths())[1]! - restWidths[1]!)).toBeLessThan(1);
});

test('nome: a tabela de larguras corresponde à fonte carregada', async ({ page }) => {
  const measured = await page.evaluate(async (glyphs) => {
    await document.fonts.ready;
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;font:800 1000px Anybody';
    document.body.append(probe);
    return glyphs.map((glyph) =>
      [50, 100, 150].map((width) => {
        probe.textContent = glyph;
        probe.style.fontStretch = `${width}%`;
        return probe.getBoundingClientRect().width / 1000;
      }),
    );
  }, Object.keys(ADVANCES));
  Object.values(ADVANCES).forEach((expected, i) => {
    expected.forEach((advance, j) => expect(measured[i]![j]).toBeCloseTo(advance, 2));
  });
});

test('nome: funciona pelo teclado', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Letra com mais espaço' });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', /^“J” de Juan\. O fluxo trava/);
  await expect(page.locator('.jam [data-jam]')).not.toHaveText('no “u”');
});

test('bancada: reforçar fora do gargalo não adianta; reforçar o gargalo muda o limite', async ({ page }) => {
  const result = page.locator('flow-bench .result');
  await expect(result).toHaveText(/Entram 9 pedidos por semana e saem\s4\./);

  await page.getByRole('button', { name: 'Reforçar código' }).focus();
  await page.keyboard.press('Enter');
  await expect(result).toContainText('A vazão continua em 4 por semana.');

  await page.getByRole('button', { name: 'Reforçar regra de negócio' }).focus();
  await page.keyboard.press('Space');
  await expect(result).toHaveText('A vazão subiu de 4 para 6 por semana. Agora quem limita é a revisão.');
  await expect(page.locator('flow-bench [aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('flow-bench li[data-jam="true"]')).toContainText('Revisão');

  await page.getByRole('button', { name: 'Recomeçar' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('flow-bench li[data-jam="true"]')).toContainText('Regra de negócio');
  await expect(page.getByRole('button', { name: 'Reforçar pedido' })).toBeFocused();
});

test('legado: o controle migra as partes uma a uma', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Partes migradas' });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('flow-strangler .caption')).toHaveText(
    '4 de 8 partes migradas. O legado ainda atende 4.',
  );
  await expect(page.locator('.part[data-home="novo"]')).toHaveCount(4);
  await page.keyboard.press('End');
  await expect(page.locator('.part[data-home="legado"]')).toHaveCount(0);
});

test('saga: com o provedor fora do ar, desfaz só o que foi feito', async ({ page }) => {
  const finalStates = () =>
    page
      .locator('flow-saga li')
      .evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset['state']));
  await page.evaluate(() => {
    const log: string[] = [];
    Object.assign(window, { log });
    new MutationObserver((changes) => {
      for (const { target } of changes) {
        const item = target as HTMLElement;
        const step = [...item.parentElement!.children].indexOf(item);
        const entry = `${step} ${item.dataset['state']}`;
        if (item.dataset['state'] !== 'waiting' && !log.includes(entry)) log.push(entry);
      }
    }).observe(document.querySelector('flow-saga')!, { attributeFilter: ['data-state'], subtree: true });
  });
  await page.getByRole('button', { name: 'Executar com o provedor fora do ar' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(finalStates).toEqual(['undone', 'undone', 'failed', 'waiting']);
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([
    '0 done',
    '1 done',
    '2 failed',
    '1 undone',
    '0 undone',
  ]);
  await expect(page.locator('flow-saga .caption')).toContainText('As 2 etapas anteriores foram desfeitas');

  await page.getByRole('button', { name: 'Executar', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(finalStates).toEqual(['done', 'done', 'done', 'done']);
});

test('webhook: processa uma vez, ignora a repetição e recusa a assinatura inválida', async ({ page }) => {
  const latest = page.locator('flow-webhook li').first();
  const press = async (name: string) => {
    await page.getByRole('button', { name }).focus();
    await page.keyboard.press('Enter');
  };
  await press('Enviar evento novo');
  await expect(latest).toHaveText(/Evento 3\s+processado/);
  await press('Reenviar o último');
  await expect(latest).toHaveText(/Evento 3\s+ignorado/);
  await press('Enviar com assinatura inválida');
  await expect(latest).toHaveText(/Evento 4\s+recusado/);
  await expect(page.locator('flow-webhook .caption')).toContainText(
    '7 eventos recebidos, 3 efeitos aplicados.',
  );
});

test('topologia: escolher um evento acende quem publica e quem recebe', async ({ page }) => {
  await page.getByRole('radio', { name: 'Funcionário cadastrado' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Situação do funcionário alterada' })).toBeChecked();
  await expect(page.locator('flow-topology .description')).toContainText('Finanças avisa Usuários');
  await expect(page.locator('.wide [data-role="publica"]')).toHaveAttribute('data-node', 'finance');
  await expect(page.locator('.wide [data-role="consome"]')).toHaveAttribute('data-node', 'user');
  await expect(page.locator('.wide .edge[data-active="true"]')).toHaveCount(1);
});

test('pausar para todos os laços e a escolha é lembrada', async ({ page }) => {
  const canvas = page.locator('flow-name canvas');
  expect(await isMoving(canvas)).toBe(true);
  await page.getByRole('button', { name: 'Pausar movimento' }).first().click();
  await expect(page.getByRole('button', { name: 'Retomar movimento' })).toHaveCount(2);
  expect(await isMoving(canvas)).toBe(false);

  await page.reload();
  expect(await isMoving(canvas)).toBe(false);
  await page.locator('flow-bench').scrollIntoViewIfNeeded();
  expect(await isMoving(page.locator('flow-bench canvas'))).toBe(false);

  await page.getByRole('button', { name: 'Retomar movimento' }).last().click();
  await page.locator('flow-bench .line').scrollIntoViewIfNeeded();
  expect(await isMoving(page.locator('flow-bench canvas'))).toBe(true);
});

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('nada se move e cada demonstração mostra o resultado final', async ({ page }) => {
    const canvas = page.locator('flow-name canvas');
    expect(await isMoving(canvas)).toBe(false);
    await expect(page.getByRole('button', { name: 'Pausar movimento' })).toHaveCount(0);

    const before = await drawing(canvas);
    await page.locator('.letter').first().hover();
    expect(await drawing(canvas)).not.toBe(before);

    await page.getByRole('button', { name: 'Executar com o provedor fora do ar' }).click();
    await expect(page.locator('flow-saga .caption')).toContainText('foram desfeitas', { timeout: 200 });

    const bench = page.locator('flow-bench canvas');
    const queued = await drawing(bench);
    await page.getByRole('button', { name: 'Reforçar regra de negócio' }).click();
    expect(await drawing(bench)).not.toBe(queued);
    expect(await isMoving(bench)).toBe(false);
  });
});

test.describe('no toque', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('tocar numa letra a alarga e ela fica assim', async ({ page }) => {
    const width = () =>
      page
        .locator('.letter')
        .nth(6)
        .evaluate((letter) => parseFloat(getComputedStyle(letter).fontStretch));
    const before = await width();
    await page.locator('.letter').nth(6).tap();
    await expect.poll(width).toBeGreaterThan(before + 20);
    const after = await width();
    await page.waitForTimeout(600);
    expect(await width()).toBeGreaterThanOrEqual(after - 1);
  });

  test('todo alvo de toque tem pelo menos 44px de altura', async ({ page }) => {
    const small = await page
      .locator('button:visible, a:visible, summary:visible, input:visible')
      .evaluateAll((elements) =>
        elements
          .filter(
            (element) => !element.classList.contains('skip') && element.getBoundingClientRect().height < 43.5,
          )
          .map((element) => `${element.outerHTML.slice(0, 80)} ${element.getBoundingClientRect().height}`),
      );
    expect(small).toEqual([]);
  });
});
