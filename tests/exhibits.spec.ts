import { expect, test } from '@playwright/test';
import { PAGES } from './site';
import { drawing, isMoving } from './support';
import { ADVANCES } from '../src/exhibits/letters/model';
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

test('legado: de uma vez um defeito derruba tudo; por partes, só a dele', async ({ page }) => {
  await page.goto('/casos/strangler/');
  const demo = page.locator('flow-strangler');
  const button = demo.getByRole('button');
  const caption = demo.locator('.caption');
  const whole = demo.locator('[data-worst="whole"]');
  const parts = demo.locator('[data-worst="parts"]');
  await expect(demo.locator('.hook')).toBeHidden();

  await button.focus();
  await expect(button).toHaveText('Trocar tudo de uma vez');
  await page.keyboard.press('Enter');
  await expect(caption).toHaveText('A parte 3 tinha um defeito escondido, e ele derrubou o sistema inteiro.');
  await expect(whole).toHaveText('80');
  await expect(parts).toHaveText('–');
  await expect(button).toHaveText('Voltar tudo para o antigo');
  await page.keyboard.press('Enter');
  await expect(caption).toHaveText('Voltar também parou todo mundo. E a troca inteira ficou para outro dia.');
  await expect(demo.locator('li[data-state="old"]')).toHaveCount(8);
  await expect(caption).not.toContainText('strangler');

  await demo.getByRole('checkbox', { name: /facade/ }).check();
  await button.focus();
  for (const part of [1, 2, 3]) {
    await expect(button).toHaveText(`Passar a parte ${part}`);
    await page.keyboard.press('Enter');
  }
  await expect(caption).toHaveText('Só a parte 3 falhou. As outras 70 pessoas seguem atendidas.');
  await expect(parts).toHaveText('10');
  await expect(whole).toHaveText('80');
  await expect(demo.locator('.hook')).toBeHidden();
  await expect(button).toHaveText('Devolver a parte 3 ao antigo');
  await page.keyboard.press('Enter');
  await expect(caption).toContainText('Isso é strangler fig. O preço: dois sistemas vivos');
  await expect(demo.locator('.hook')).toHaveText(
    'E quando a parte nova e a antiga precisam gravar o mesmo dado?',
  );
  await expect(demo.locator('li[data-state="new"]')).toHaveCount(2);
  for (const part of [4, 5, 6, 7, 8]) {
    await expect(button).toHaveText(`Passar a parte ${part}`);
    await page.keyboard.press('Enter');
  }
  await expect(caption).toContainText('Só falta a parte 3.');
  await expect(button).toHaveText('Recomeçar');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button).toHaveText('Passar a parte 1');
});

test('legado: com movimento reduzido, a volta mostra o mesmo placar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/casos/strangler/');
  const demo = page.locator('flow-strangler');
  await demo.getByRole('button').click();
  await expect(demo.locator('[data-worst="whole"]')).toHaveText('80');
  await expect(demo.locator('.caption')).toContainText('derrubou o sistema inteiro');
});

test('saga: sem compensação o crédito fica cobrado; com ela, volta de trás para frente', async ({ page }) => {
  await page.goto('/casos/saga/');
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
  await page.goto('/casos/webhook/');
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
  await page.goto('/casos/webhook/');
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
  await page.goto('/projetos/fitcore/');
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

test('saga: responde na hora, também ao executar de novo', async ({ page }) => {
  await page.goto('/casos/saga/');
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
  for (const id of ['saga', 'webhook', 'locks']) {
    test(`${id}: nenhum clique move os controles, em ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/casos/${id}/`);
      const exhibit = page.locator(`flow-${id}`);
      // Tudo que se lê ou se toca fica onde estava; só o espaço do gancho, abaixo de tudo, pode surgir.
      const measure = () =>
        exhibit.evaluate((root) => {
          const top = root.getBoundingClientRect().top;
          const room = root.querySelector('.hook-room')!.getBoundingClientRect().height;
          return {
            fixed: [...root.querySelectorAll('button, .check, .caption')].map((element) => {
              const box = element.getBoundingClientRect();
              return [Math.round(box.top - top), Math.round(box.height)];
            }),
            rest: Math.round(root.getBoundingClientRect().height - room),
            room,
          };
        });
      const before = await measure();
      expect(before.room).toBe(0);
      let room = 0;
      for (const checked of [false, true]) {
        await exhibit.getByRole('checkbox').setChecked(checked);
        for (const button of await exhibit.getByRole('button').all()) {
          await button.click();
          await page.waitForTimeout(5000);
          const after = await measure();
          expect(after.fixed).toEqual(before.fixed);
          expect(after.rest).toBe(before.rest);
          // Depois de aberto, o lugar não se fecha: nada encolhe sob o dedo.
          expect(after.room).toBeGreaterThanOrEqual(room);
          room = after.room;
        }
      }
      expect(room).toBeGreaterThan(0);
    });
  }
}

test('saga: em 1440x900 o veredito aparece inteiro sem rolar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/casos/saga/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('flow-saga .caption')).toBeInViewport({ ratio: 1 });
});

for (const [id, ending] of [
  ['webhook', 'Pagou uma vez e recebeu duas.'],
  ['locks', 'Deadlock'],
] as const) {
  test(`${id}: com o movimento pausado, o clique mostra o fim na hora`, async ({ page }) => {
    await page.goto(`/casos/${id}/`);
    await page.getByRole('button', { name: 'Pausar movimento' }).click();
    const caption = await page.locator(`flow-${id}`).evaluate((root) => {
      root.querySelector<HTMLButtonElement>('[data-run]')!.click();
      return root.querySelector('.caption')!.textContent;
    });
    expect(caption).toContain(ending);
  });
}

test('topologia: a legenda explica todo tipo de nó que aparece', async ({ page }) => {
  await page.goto('/projetos/fitcore/');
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
    await page.goto('/');
    const boost = page.getByRole('button', { name: 'Gerar código com IA' });
    await boost.scrollIntoViewIfNeeded();
    const before = await boost.screenshot({ animations: 'disabled' });
    await boost.press('Enter');
    await page.waitForTimeout(300);
    expect(before.equals(await boost.screenshot({ animations: 'disabled' }))).toBe(false);

    await page.goto('/casos/strangler/');
    const facade = page.getByRole('checkbox', { name: /facade/ });
    await facade.scrollIntoViewIfNeeded();
    const unchecked = await facade.screenshot({ animations: 'disabled' });
    await facade.check();
    expect(unchecked.equals(await facade.screenshot({ animations: 'disabled' }))).toBe(false);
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
    await page.getByRole('button', { name: 'Conversar com quem opera' }).click();
    expect(await drawing(bench)).not.toBe(queued);
    expect(await isMoving(bench)).toBe(false);

    await page.goto('/casos/saga/');
    await page.getByLabel('Compensar se a IA falhar').check();
    await page.getByRole('button', { name: 'Pedir com a IA fora do ar' }).click();
    await expect(page.locator('flow-saga .caption')).toContainText('Isso é uma Saga', { timeout: 200 });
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

  for (const path of PAGES) {
    test(`todo alvo de toque tem pelo menos 44px de altura em ${path}`, async ({ page }) => {
      await page.goto(path);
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
  }
});

test('cadastro: a chamada direta falha, a fila segura o aviso e o nome só vem no fim', async ({ page }) => {
  await page.goto('/projetos/fitcore/');
  const signup = page.locator('flow-signup');
  const button = signup.locator('[data-run]');
  const height = () => signup.evaluate((root) => root.getBoundingClientRect().height);
  const before = await height();
  await expect(signup.locator('.mode')).toContainText('o FitCore não faz assim');

  await button.click();
  await expect(button).toHaveText('Cadastrar funcionário');
  await button.click();
  await expect(signup.locator('.caption')).toContainText('O cadastro falhou');
  await expect(signup.locator('.users .status')).toHaveText('cadastro falhou');
  expect(await height()).toBe(before);

  await signup.getByRole('checkbox').check();
  await expect(signup.locator('.mode')).toHaveText('Como o FitCore faz');
  await button.click();
  await expect(button).toHaveText('Religar a Análise');
  await expect(signup.locator('[data-service="analytics"] .link-text')).toHaveText('fila: 1');
  await expect(signup.locator('[data-service="finance"] .status')).toHaveText('recebeu');
  await expect(signup).not.toContainText('publish/subscribe');
  await expect(signup.locator('.hook')).toBeHidden();
  expect(await height()).toBe(before);

  await button.click();
  await expect(signup.locator('.caption')).toContainText('publish/subscribe');
  await expect(signup.locator('[data-service="analytics"] .link-text')).toHaveText('fila: 0');
  await expect(signup.locator('.hook')).toBeVisible();

  await button.click();
  await expect(signup.getByRole('checkbox')).not.toBeChecked();
  await expect(button).toHaveText('Derrubar a Análise');
});

test('cadastro: pelo teclado, sem movimento, cada passo mostra o fim na hora', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/projects/fitcore/');
  const signup = page.locator('flow-signup');
  await signup.locator('[data-run]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(signup.locator('.caption')).toContainText('sign-up failed', { timeout: 300 });
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(signup.locator('[data-service="analytics"] .link-text')).toHaveText('queue: 1', {
    timeout: 300,
  });
});

test('cadastro: um segundo toque no meio da animação leva ao fim dela', async ({ page }) => {
  await page.goto('/projetos/fitcore/');
  const signup = page.locator('flow-signup');
  const button = signup.locator('[data-run]');
  await button.click();
  await button.click();
  await button.click();
  await expect(signup.locator('.caption')).toContainText('O cadastro falhou', { timeout: 300 });
});

test('cadastro: no celular, a demonstração com o botão cabe na tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projetos/fitcore/');
  const top = await page.locator('flow-signup').evaluate((root) => root.getBoundingClientRect().top);
  const bottom = await page
    .locator('flow-signup .actions')
    .evaluate((root) => root.getBoundingClientRect().bottom);
  expect(bottom - top).toBeLessThan(844 - 80);
});
