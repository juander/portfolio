import { expect, test, type Locator } from '@playwright/test';
import { ADVANCES } from '../src/exhibits/letters/model';
import { TRANSITION } from '../src/exhibits/bench/model';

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

  await page.locator('flow-bench').getByRole('button', { name: 'Recomeçar' }).focus();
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

test('legado: as marcas desenhadas seguem para onde a parte está', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Partes migradas' });
  await slider.scrollIntoViewIfNeeded();
  /** Marcas desenhadas depois do bloco do legado, a caminho dos serviços novos. */
  const pastLegacy = () =>
    page.locator('flow-strangler canvas').evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const from = Math.round(canvas.width * 0.55);
      const { data } = canvas.getContext('2d')!.getImageData(from, 0, canvas.width - from, canvas.height);
      return data.filter((value, i) => i % 4 === 3 && value > 0).length;
    });
  await slider.fill('0');
  expect(await pastLegacy()).toBe(0);
  await slider.fill('8');
  expect(await pastLegacy()).toBeGreaterThan(0);
});

test('saga: sem compensação o crédito fica cobrado; com ela, volta de trás para frente', async ({ page }) => {
  const saga = page.locator('flow-saga');
  const finalStates = () =>
    saga.locator('li').evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset['state']));
  const fail = page.getByRole('button', { name: 'Pedir com a IA fora do ar' });
  await expect(saga.locator('.hook')).toBeHidden();

  await fail.focus();
  await page.keyboard.press('Enter');
  await expect.poll(finalStates).toEqual(['done', 'done', 'failed', 'waiting']);
  await expect(saga.locator('.caption')).toContainText('Você pagou e não recebeu nada');
  await expect(saga.locator('[data-field="credits"]')).toHaveText('9 de 10');
  await expect(saga.locator('.caption')).not.toContainText('Saga');

  await saga.getByLabel('Compensar se a IA falhar').check();
  await expect.poll(finalStates).toEqual(['waiting', 'waiting', 'waiting', 'waiting']);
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
  await fail.click();
  await expect.poll(finalStates).toEqual(['undone', 'undone', 'failed', 'waiting']);
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([
    '0 done',
    '1 done',
    '2 failed',
    '1 undone',
    '0 undone',
  ]);
  await expect(saga.locator('.caption')).toContainText('Isso é uma Saga');
  await expect(saga.locator('[data-field="credits"]')).toHaveText('10 de 10');
  await expect(saga.locator('.hook')).toBeVisible();

  await page.getByRole('button', { name: 'Pedir o resumo', exact: true }).click();
  await expect.poll(finalStates).toEqual(['done', 'done', 'done', 'done']);
  await expect(saga.locator('.hook')).toBeHidden();
});

test('webhook: sem conferir, o aviso repetido e o falso viram créditos sem pagamento', async ({ page }) => {
  const webhook = page.locator('flow-webhook');
  await webhook.getByRole('button', { name: 'Repetir o aviso' }).focus();
  await page.keyboard.press('Enter');
  await expect(webhook.locator('.caption')).toHaveText('Pagou uma vez e recebeu duas.');
  await expect(webhook.locator('.coin[data-state="excess"]')).toHaveCount(5);
  await expect(webhook.locator('.hook')).toBeHidden();

  await webhook.getByRole('button', { name: 'Mandar um aviso falso' }).click();
  await expect(webhook.locator('.balance')).toHaveText('Créditos: 5, sendo 5 sem pagamento');
});

test('webhook: conferindo, entra uma vez, o falso é recusado e só então aparecem os nomes', async ({
  page,
}) => {
  const webhook = page.locator('flow-webhook');
  await expect(webhook).not.toContainText(/idempotência|assinatura/);
  await webhook.getByLabel('Conferir cada aviso antes de creditar').check();
  await webhook.getByRole('button', { name: 'Repetir o aviso' }).click();
  await expect(webhook.locator('.caption')).toContainText('idempotência');
  await expect(webhook.locator('.balance')).toHaveText('Créditos: 5');
  await expect(webhook.locator('.hook')).toBeVisible();

  await webhook.getByRole('button', { name: 'Mandar um aviso falso' }).click();
  await expect(webhook.locator('.caption')).toContainText('assinatura');
  await expect(webhook.locator('.balance')).toHaveText('Créditos: 0');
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

test('nome: o controle, o toque e o ponteiro contam a mesma história', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Letra com mais espaço' });
  const width = (index: number) =>
    page
      .locator('.letter')
      .nth(index)
      .evaluate((letter) => parseFloat(getComputedStyle(letter).fontStretch));

  await slider.fill('3');
  await expect.poll(() => width(2)).toBeGreaterThan(120);
  await page.locator('.letter').nth(6).hover();
  await expect.poll(() => width(6)).toBeGreaterThan(120);
  await page.mouse.move(5, 5);
  await expect.poll(() => width(2)).toBeGreaterThan(120);

  await page.setViewportSize({ width: 600, height: 800 });
  await expect(slider).toHaveValue('0');
  await expect(slider).toHaveAttribute('aria-valuetext', /^Nenhuma/);
});

test('bancada: o leitor de tela ouve um gargalo só', async ({ page }) => {
  const jams = async () =>
    (await page.locator('flow-bench ol').ariaSnapshot()).match(/gargalo/g)?.length ?? 0;
  expect(await jams()).toBe(1);
  await page.getByRole('button', { name: 'Reforçar regra de negócio' }).click();
  await expect.poll(jams).toBe(1);
});

test('bancada: pausar logo depois de reforçar mostra o estado final', async ({ page }) => {
  const canvas = page.locator('flow-bench canvas');
  const boost = page.getByRole('button', { name: 'Reforçar regra de negócio' });
  const pause = page.locator('flow-bench').getByRole('button', { name: /movimento/ });
  await pause.click();
  await boost.click();
  const settled = await drawing(canvas);
  await page.locator('flow-bench').getByRole('button', { name: 'Recomeçar' }).click();
  await pause.click();
  await boost.click();
  await page.waitForTimeout(150);
  await pause.click();
  expect(await drawing(canvas)).toBe(settled);
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test(`bancada: a frase fica à vista ao tocar em cada botão, em ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const result = page.locator('flow-bench .result');
    for (const button of await page.locator('flow-bench li button').all()) {
      await button.click();
      await expect(result).toBeInViewport({ ratio: 1 });
      const covered = await button.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return document.elementFromPoint(left + width / 2, top + height / 2) !== element;
      });
      expect(covered).toBe(false);
    }
    await page.locator('#contato').scrollIntoViewIfNeeded();
    await expect(result).not.toBeInViewport();
  });
}

for (const width of [1440, 390]) {
  test(`bancada: de um reforço para outro, a fila desenhada acompanha a frase, em ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('flow-bench .line').scrollIntoViewIfNeeded();
    /** Etapa com mais marcas desenhadas na faixa. */
    const longestQueue = () =>
      page.locator('flow-bench .line').evaluate((line) => {
        const canvas = line.querySelector('canvas')!;
        const box = canvas.getBoundingClientRect();
        const density = canvas.width / box.width;
        const drawn = [...line.querySelectorAll('.strip')].map((strip) => {
          const { left, top, width, height } = strip.getBoundingClientRect();
          const area = [left - box.left, top - box.top, width, height].map((n) => Math.round(n * density));
          const { data } = canvas.getContext('2d')!.getImageData(area[0]!, area[1]!, area[2]!, area[3]!);
          return data.filter((value, i) => i % 4 === 3 && value > 0).length;
        });
        return drawn.indexOf(Math.max(...drawn));
      });
    expect(await longestQueue()).toBe(1);
    for (const [name, jam] of [
      ['Reforçar regra de negócio', 3],
      ['Reforçar código', 1],
      ['Reforçar regra de negócio', 3],
      ['Reforçar revisão', 1],
    ] as const) {
      await page.getByRole('button', { name }).press('Enter');
      await page.waitForTimeout(TRANSITION * 1000);
      expect(await longestQueue(), name).toBe(jam);
    }
  });
}

test('saga: responde na hora, também ao executar de novo', async ({ page }) => {
  const changesAtOnce = () =>
    page.locator('flow-saga').evaluate((saga) => {
      const states = () => [...saga.querySelectorAll('li')].map((item) => item.dataset['state']).join();
      const before = states();
      saga.querySelector<HTMLButtonElement>('[data-run="ok"]')!.click();
      return before !== states();
    });
  expect(await changesAtOnce()).toBe(true);
  await expect(page.locator('flow-saga li[data-state="done"]')).toHaveCount(4);
  expect(await changesAtOnce()).toBe(true);
});

for (const width of [360, 1440]) {
  for (const id of ['webhook', 'locks']) {
    test(`${id}: nenhum clique muda a altura, em ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const exhibit = page.locator(`flow-${id}`);
      const height = () => exhibit.evaluate((element) => element.clientHeight);
      const before = await height();
      for (const checked of [false, true]) {
        await exhibit.getByRole('checkbox').setChecked(checked);
        for (const button of await exhibit.getByRole('button').all()) {
          await button.click();
          await page.waitForTimeout(5000);
          expect(await height()).toBe(before);
        }
      }
    });
  }
}

test('webhook e locks: com o movimento pausado, o clique mostra o fim na hora', async ({ page }) => {
  await page.getByRole('button', { name: 'Pausar movimento' }).first().click();
  const atOnce = (selector: string) =>
    page.locator(selector).evaluate((root) => {
      root.querySelector<HTMLButtonElement>('[data-run]')!.click();
      return root.querySelector('.caption')!.textContent;
    });
  expect(await atOnce('flow-webhook')).toBe('Pagou uma vez e recebeu duas.');
  expect(await atOnce('flow-locks')).toContain('Deadlock');
});

test('topologia: a legenda explica todo tipo de nó que aparece', async ({ page }) => {
  await expect(page.locator('flow-topology .legend')).toContainText('troca eventos, mas não este');
  await page.getByRole('radio', { name: 'Situação do funcionário alterada' }).check();
  const idle = page.locator('.wide .node:not([data-role]):not([data-silent="true"]) rect').first();
  expect(await idle.evaluate((rect) => getComputedStyle(rect).stroke)).not.toBe('rgba(0, 0, 0, 0)');
});

test('os laços param com a aba oculta e voltam com ela', async ({ page }) => {
  const canvas = page.locator('flow-name canvas');
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  expect(await isMoving(canvas)).toBe(false);
  await setHidden(false);
  expect(await isMoving(canvas)).toBe(true);
});

test('os laços seguem a última notícia de visibilidade do lote', async ({ page }) => {
  await page.addInitScript(() => {
    const Native = window.IntersectionObserver;
    window.IntersectionObserver = class extends Native {
      constructor(callback: IntersectionObserverCallback) {
        super((entries, observer) => {
          const stale = entries.map((entry) => ({ ...entry, isIntersecting: !entry.isIntersecting }));
          callback([...stale, ...entries], observer);
        });
      }
    };
  });
  await page.reload();
  expect(await isMoving(page.locator('flow-name canvas'))).toBe(true);
});

test('alto contraste: o que está escolhido continua distinguível', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    await page.reload();
    const boost = page.getByRole('button', { name: 'Reforçar código' });
    await boost.scrollIntoViewIfNeeded();
    const before = await boost.screenshot({ animations: 'disabled' });
    await boost.press('Enter');
    await page.waitForTimeout(300);
    expect(before.equals(await boost.screenshot({ animations: 'disabled' }))).toBe(false);

    const slider = page.getByRole('slider', { name: 'Partes migradas' });
    await slider.scrollIntoViewIfNeeded();
    const start = await slider.screenshot();
    await slider.fill('8');
    expect(start.equals(await slider.screenshot())).toBe(false);
  }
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

    await page.getByLabel('Compensar se a IA falhar').check();
    await page.getByRole('button', { name: 'Pedir com a IA fora do ar' }).click();
    await expect(page.locator('flow-saga .caption')).toContainText('Isso é uma Saga', { timeout: 200 });

    const redraws = await page.evaluate(async () => {
      const { clearRect } = CanvasRenderingContext2D.prototype;
      let count = 0;
      CanvasRenderingContext2D.prototype.clearRect = function (...area) {
        count++;
        clearRect.apply(this, area);
      };
      const stage = document.querySelector('flow-name .stage')!;
      for (let x = 100; x < 900; x += 20) {
        stage.dispatchEvent(
          new PointerEvent('pointermove', { pointerType: 'mouse', clientX: x, clientY: 200 }),
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
      return count;
    });
    expect(redraws).toBe(1);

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
    await expect(page.getByRole('slider', { name: 'Letra com mais espaço' })).toHaveValue('7');
  });

  test('todo alvo de toque tem pelo menos 44px de altura', async ({ page }) => {
    const small = await page
      .locator('button:visible, a:visible, summary:visible, input:visible')
      .evaluateAll((elements) =>
        elements
          .filter(
            // Numa caixa de seleção, o alvo é o rótulo inteiro.
            (element) =>
              !element.classList.contains('skip') &&
              (element.closest('label.check') ?? element).getBoundingClientRect().height < 43.5,
          )
          .map((element) => `${element.outerHTML.slice(0, 80)} ${element.getBoundingClientRect().height}`),
      );
    expect(small).toEqual([]);
  });
});

test.describe('com o zoom abaixo de 100%', () => {
  test.use({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 0.67 });

  test('bancada: as marcas não deixam rastro na direita', async ({ page }) => {
    const canvas = page.locator('flow-bench canvas');
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    // Uma marca solta tem poucos px de largura; um trecho contínuo comprido é rastro que não foi apagado.
    const longest = await canvas.evaluate((element) => {
      const { width, height } = element as HTMLCanvasElement;
      const { data } = (element as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height);
      let longest = 0;
      for (let y = 0; y < height; y++) {
        let run = 0;
        for (let x = 0; x < width; x++) {
          run = data[(y * width + x) * 4 + 3]! > 0 ? run + 1 : 0;
          longest = Math.max(longest, run);
        }
      }
      return longest;
    });
    expect(longest).toBeLessThan(30);
  });
});
