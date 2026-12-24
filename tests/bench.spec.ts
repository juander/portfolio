import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { TOKENS, TRANSITION, combinations, evaluate, type DecisionId } from '../src/exhibits/bench/model';
import { text } from '../src/exhibits/bench/text';
import { drawing } from './support';

test.beforeEach(({ page }) => page.goto('/'));

const bench = (page: Page) => page.locator('flow-bench');
const decision = (page: Page, name: string) => bench(page).getByRole('button', { name, exact: true });
const tokensIn = (page: Page, place: string) => page.locator(`flow-bench ${place} .token`);

const TALK = 'Conversar com quem opera';
const HIRE = 'Contratar devs';
const AI = 'Gerar código com IA';
const PRS = 'PRs menores';
const DEPLOY = 'Automatizar o deploy';

test('bancada: gastar conta causa e efeito, e a decisão errada piora a linha', async ({ page }) => {
  const result = page.locator('flow-bench .result');
  await expect(result).toHaveText(/Entram 9 pedidos por semana e saem\s4\./);
  await expect(tokensIn(page, '.tray')).toHaveCount(TOKENS);

  await decision(page, AI).focus();
  await page.keyboard.press('Enter');
  await expect(result).toHaveText(
    'O código quase dobrou, mas a revisão afogou. A vazão continua em 4 e agora trava na regra de negócio e na revisão.',
  );
  await expect(page.locator('flow-bench ol li').nth(1)).toContainText('até 13 por semana, 6 a mais');
  await expect(page.locator('flow-bench ol li').nth(2)).toContainText('até 4 por semana, 3 a menos');
  await expect(tokensIn(page, '.tray')).toHaveCount(TOKENS - 1);
  await expect(decision(page, AI).locator('.token')).toHaveCount(1);
  await expect(page.locator('flow-bench .left')).toHaveText('Restam 2 fichas.');

  await decision(page, HIRE).focus();
  await page.keyboard.press('Space');
  await expect(result).toContainText('quem sabia a regra parou para explicar. A vazão caiu de 4 para 3');
});

test('bancada: desfazer devolve a ficha e a linha volta ao que era', async ({ page }) => {
  const result = page.locator('flow-bench .result');
  const stages = page.locator('flow-bench ol');
  const start = await stages.innerText();
  await decision(page, HIRE).click();
  await decision(page, PRS).click();
  await decision(page, HIRE).click();
  await expect(result).toContainText('Sem as contratações, a vazão subiu de 3 para 4');
  await expect(decision(page, HIRE)).toHaveAttribute('aria-pressed', 'false');
  await decision(page, PRS).click();
  await expect(result).toContainText('Entram 9 pedidos por semana');
  await expect(tokensIn(page, '.tray')).toHaveCount(TOKENS);
  await expect.poll(() => stages.innerText()).toBe(start);
});

test('bancada: sem ficha, as outras decisões explicam o porquê e apontam a saída', async ({ page }) => {
  const left = page.locator('flow-bench .left');
  const result = page.locator('flow-bench .result');
  for (const name of [TALK, PRS, DEPLOY]) await decision(page, name).click();
  await expect(left).toHaveText(
    'Fichas gastas: de 4 para 6 por semana. Desfaça uma e compare outro caminho.',
  );
  await expect(tokensIn(page, '.tray')).toHaveCount(0);

  const blocked = decision(page, AI);
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  await expect(blocked).toHaveAccessibleDescription(/Muito mais código.*Não há ficha livre/);
  await expect(bench(page).locator('ul [aria-disabled="true"]')).toHaveCount(3);

  // Continua ao alcance do teclado: o clique responde em vez de cair no vazio.
  const phrase = await result.textContent();
  await blocked.focus();
  await page.keyboard.press('Enter');
  await expect(left).toContainText('Não há ficha livre.');
  await expect(blocked).toHaveAttribute('aria-pressed', 'false');
  await expect(result).toHaveText(phrase!);

  await decision(page, DEPLOY).click();
  await expect(left).toHaveText('Resta 1 ficha.');
  await expect(bench(page).locator('ul [aria-disabled="true"]')).toHaveCount(0);
  await expect(blocked).toHaveAccessibleDescription('Muito mais código na mesma semana.');
});

test('bancada: só com o teclado, gastar tudo e recomeçar', async ({ page }) => {
  const reset = bench(page).getByRole('button', { name: 'Recomeçar' });
  await expect(reset).toBeDisabled();
  await decision(page, HIRE).focus();
  for (const key of ['Space', 'Enter', 'Space']) {
    await page.keyboard.press(key);
    await page.keyboard.press('Tab');
  }
  await expect(bench(page).locator('[aria-pressed="true"]')).toHaveCount(TOKENS);
  await expect(decision(page, PRS)).toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await expect(reset).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(decision(page, HIRE)).toBeFocused();
  await expect(bench(page).locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(tokensIn(page, '.tray')).toHaveCount(TOKENS);
  await expect(page.locator('flow-bench li[data-jam="true"]')).toContainText('Regra de negócio');
});

test('bancada: o leitor de tela ouve os mesmos gargalos da frase', async ({ page }) => {
  const jams = async () =>
    (await page.locator('flow-bench ol').ariaSnapshot()).match(/gargalo/g)?.length ?? 0;
  expect(await jams()).toBe(1);
  await decision(page, AI).click();
  await expect.poll(jams).toBe(2);
  await decision(page, TALK).click();
  await expect.poll(jams).toBe(1);
  await expect(page.locator('flow-bench li[data-jam="true"]')).toContainText('Revisão');
  await expect(page.locator('flow-bench .result')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('flow-bench .left')).toHaveAttribute('aria-live', 'polite');
});

test('bancada: axe sem violações com as fichas gastas, em português e em inglês', async ({ page }) => {
  for (const [path, lang] of [
    ['/', 'pt'],
    ['/en/', 'en'],
  ] as const) {
    await page.goto(path);
    for (const id of ['ia', 'prs', 'conversar'] as const)
      await decision(page, text[lang].decisions[id].label).click();
    await page.waitForTimeout(600);
    const { violations } = await new AxeBuilder({ page })
      .include('flow-bench')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations).toEqual([]);
  }
});

test('bancada: a ficha viaja até a decisão em vez de saltar', async ({ page }) => {
  const button = decision(page, TALK);
  await button.scrollIntoViewIfNeeded();
  const path = await button.evaluate(
    (element) =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = [];
        const start = performance.now();
        (element as HTMLElement).click();
        const token = element.querySelector('.token')!;
        const watch = () => {
          const { x, y } = token.getBoundingClientRect();
          const slot = token.parentElement!.getBoundingClientRect();
          seen.push(Math.round(Math.hypot(x - slot.x, y - slot.y)));
          if (performance.now() - start < 700) requestAnimationFrame(watch);
          else resolve(seen);
        };
        requestAnimationFrame(watch);
      }),
  );
  expect(new Set(path).size).toBeGreaterThan(5);
  expect(path.at(-1)).toBeLessThanOrEqual(6);
});

test('bancada: pausar logo depois de gastar mostra o estado final', async ({ page }) => {
  const canvas = page.locator('flow-bench canvas');
  const pause = bench(page).getByRole('button', { name: /movimento/ });
  await pause.click();
  await decision(page, TALK).click();
  const token = decision(page, TALK).locator('.token');
  expect(await token.evaluate((element) => element.getAnimations().length)).toBe(0);
  const settled = await drawing(canvas);
  await bench(page).getByRole('button', { name: 'Recomeçar' }).click();
  await pause.click();
  await decision(page, TALK).click();
  await page.waitForTimeout(150);
  await pause.click();
  expect(await drawing(canvas)).toBe(settled);
});

test('bancada: em 1440x900 a frase, as etapas e as decisões cabem juntas abaixo do menu', async ({
  page,
}) => {
  const menu = await page.locator('body > header').evaluate((header) => (header as HTMLElement).offsetHeight);
  const height = await bench(page).evaluate((element) => (element as HTMLElement).offsetHeight);
  expect(menu + height).toBeLessThanOrEqual(900);
});

/** Passa por toda combinação e volta, uma ficha por vez, e chama `visit` em cada estado. */
const everyState = (page: Page) =>
  bench(page).evaluate((element, sets) => {
    const measure = () => ({
      height: element.getBoundingClientRect().height,
      controls: [...element.querySelectorAll('ul button, .strip, [data-reset]')].map(
        (control) => control.getBoundingClientRect().top - element.getBoundingClientRect().top,
      ),
      wide: [...element.querySelectorAll<HTMLElement>('.name, .capacity, .result, .left')]
        .filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth + 1)
        .map(({ textContent }) => textContent),
      word: Math.max(
        ...[...element.querySelectorAll('li[data-jam="true"]')].map((item) => {
          const range = document.createRange();
          range.selectNodeContents(item.querySelector('.jam')!);
          const word = range.getBoundingClientRect();
          const block = item.querySelector('.block')!.getBoundingClientRect();
          return Math.max(
            block.left - word.left,
            word.right - block.right,
            block.top - word.top,
            word.bottom - block.bottom,
          );
        }),
      ),
    });
    const press = (id: string) => element.querySelector<HTMLElement>(`[data-decision="${id}"]`)!.click();
    const seen = [measure()];
    for (const set of sets) {
      for (const id of [...set, ...set]) {
        press(id);
        seen.push(measure());
      }
    }
    return seen;
  }, combinations);

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const width of [320, 360, 390, 768, 1200, 1440, 1920])
    for (const path of ['/', '/en/'])
      test(`bancada: nenhuma combinação move ou corta nada em ${width}px, em ${path}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        const [first, ...others] = await everyState(page);
        // 96 fichas gastas e as mesmas 96 devolvidas.
        expect(others).toHaveLength(192);
        for (const state of others) {
          expect(Math.abs(state.height - first!.height)).toBeLessThan(1);
          state.controls.forEach((top, i) => expect(Math.abs(top - first!.controls[i]!)).toBeLessThan(1));
        }
        for (const { wide, word } of [first!, ...others]) {
          expect(wide).toEqual([]);
          expect(word).toBeLessThanOrEqual(0);
        }
      });
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test(`bancada: a frase e as fichas ficam à vista ao tocar em cada decisão, em ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const result = page.locator('flow-bench .result');
    for (const button of await page.locator('flow-bench ul button').all()) {
      // Sem ficha livre o botão continua respondendo, mas o Playwright o trata como desabilitado.
      await button.click({ force: true });
      await expect(result).toBeInViewport({ ratio: 1 });
      await expect(page.locator('flow-bench .left')).toBeInViewport({ ratio: 1 });
      // Nada cobre a frase, as fichas nem a decisão tocada.
      for (const element of [button, result, page.locator('flow-bench .left')]) {
        const covered = () =>
          element.evaluate((target) => {
            const { left, top, width, height } = target.getBoundingClientRect();
            const hit = document.elementFromPoint(left + width / 2, top + height / 2);
            return !target.contains(hit);
          });
        // O menu pode estar no meio do deslize: vale o que fica depois que ele assenta.
        await expect.poll(covered).toBe(false);
      }
    }
    // Ficha gasta que rolou para trás da frase e da bandeja não aparece por cima delas.
    await page.locator('flow-bench [data-reset]').scrollIntoViewIfNeeded();
    // Em viagem ela passa por cima de propósito: a conferência é com as fichas paradas.
    await bench(page).evaluate((element) =>
      Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished)),
    );
    const leaking = await page.locator('flow-bench ul .token').evaluateAll((tokens) =>
      tokens.filter((token) => {
        const { left, top, bottom } = token.getBoundingClientRect();
        const cover = document.querySelector('flow-bench .tray')!.getBoundingClientRect();
        return bottom < cover.bottom && document.elementFromPoint(left + 5, top + 5) === token;
      }),
    );
    expect(leaking).toHaveLength(0);
    await page.locator('#contato').scrollIntoViewIfNeeded();
    await expect(result).not.toBeInViewport();
  });
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test(`bancada: ao sair dela, as fichas não sobem por cima da frase, em ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready);
    // A janela mudou de tamanho: a altura presa é medida de novo e o `top` chega lá com transição.
    await page.waitForTimeout(600);
    const overlap = await bench(page).evaluate(async (element) => {
      const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const end = element.getBoundingClientRect().bottom + scrollY;
      let worst = 0;
      for (let y = end - innerHeight; y < end; y += 12) {
        scrollTo({ top: y, behavior: 'instant' });
        await frame();
        const verdict = element.querySelector('.verdict')!.getBoundingClientRect();
        const tray = element.querySelector('.tray')!.getBoundingClientRect();
        if (verdict.bottom > 0) worst = Math.max(worst, verdict.bottom - tray.top);
      }
      return worst;
    });
    expect(overlap).toBeLessThan(1);
  });
}

for (const width of [1440, 390]) {
  test(`bancada: de uma decisão para outra, a fila desenhada acompanha a frase, em ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 900 });
    await page.locator('flow-bench .line').scrollIntoViewIfNeeded();
    /** Marcas desenhadas na faixa de cada etapa. */
    const queues = () =>
      page.locator('flow-bench .line').evaluate((line) => {
        const canvas = line.querySelector('canvas')!;
        const box = canvas.getBoundingClientRect();
        const density = canvas.width / box.width;
        return [...line.querySelectorAll('.strip')].map((strip) => {
          const { left, top, width, height } = strip.getBoundingClientRect();
          const area = [left - box.left, top - box.top, width, height].map((n) => Math.round(n * density));
          const { data } = canvas.getContext('2d')!.getImageData(area[0]!, area[1]!, area[2]!, area[3]!);
          return data.filter((value, i) => i % 4 === 3 && value > 0).length;
        });
      });
    const spent: DecisionId[] = [];
    const check = async () => {
      const { jams } = evaluate(spent);
      const drawn = await queues();
      const least = Math.min(...jams.map((index) => drawn[index]!));
      const loudest = Math.max(...drawn.filter((_, index) => !jams.includes(index)));
      expect(least, spent.join(' + ')).toBeGreaterThan(loudest);
    };
    await check();
    for (const id of ['conversar', 'ia', 'testes', 'ia', 'deploy', 'conversar'] as const) {
      await decision(page, text.pt.decisions[id].label).press('Enter');
      if (spent.includes(id)) spent.splice(spent.indexOf(id), 1);
      else spent.push(id);
      await page.waitForTimeout(TRANSITION * 1000);
      await check();
    }
  });
}

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('bancada: a linha travada aparece inteira e as decisões não ficam mortas na tela', async ({
    page,
  }) => {
    await expect(page.locator('flow-bench .result')).toContainText('O trabalho para na regra de negócio');
    await expect(page.locator('flow-bench .still')).toBeVisible();
    await expect(page.locator('flow-bench .jam').first()).toBeVisible();
    await expect(page.locator('flow-bench button').first()).toBeHidden();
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
