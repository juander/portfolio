import { expect, test, type Locator, type Page } from '@playwright/test';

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
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(40);
  }
};

test('carrega sem erros sob a CSP de produção', async ({ page, request }) => {
  // Publicado, vale o cabeçalho que o servidor envia. Local, o preview não lê `_headers` e a política é injetada.
  const sent = (await request.get('/')).headers()['content-security-policy'];
  const file = sent ? '' : await (await request.get('/_headers')).text();
  const policy = sent ?? /Content-Security-Policy: (.+)/.exec(file)?.[1];
  expect(policy).toBeTruthy();
  expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  if (!sent) {
    await page.route('/', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy': policy! },
      });
    });
  }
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

const topOf = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().top);

for (const width of [1440, 390]) {
  test(`o foco do teclado é visível na página inteira, em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const stops: string[] = [];
    const invisible: string[] = [];
    for (let i = 0; i < 120; i++) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const focused = document.activeElement;
        if (!focused || focused === document.body) return null;
        const outlined = (element: Element | null) => {
          if (!element) return false;
          const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
          let around = element.parentElement;
          while (around && getComputedStyle(around).backgroundColor === 'rgba(0, 0, 0, 0)') {
            around = around.parentElement;
          }
          const background = getComputedStyle(around ?? document.body).backgroundColor;
          return outlineStyle !== 'none' && parseFloat(outlineWidth) > 0 && outlineColor !== background;
        };
        // Controles transparentes que cobrem a peça mostram o foco no que está embaixo deles.
        const shown = getComputedStyle(focused).opacity === '0' ? focused.closest('label, .band') : focused;
        return { name: focused.outerHTML.slice(0, 90), visible: outlined(shown) };
      });
      if (!stop) break;
      stops.push(stop.name);
      if (!stop.visible) invisible.push(stop.name);
    }
    expect(stops.length).toBeGreaterThan(30);
    expect(invisible).toEqual([]);
  });

  test(`abrir um projeto não tira o título clicado do lugar, em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    for (const summary of await page.locator('.others summary').all()) {
      await summary.scrollIntoViewIfNeeded();
      const before = await topOf(summary);
      await summary.press('Enter');
      expect(Math.abs((await topOf(summary)) - before)).toBeLessThan(1);
    }
    expect(await page.locator('.others details[open]').count()).toBeGreaterThan(1);
  });
}

/** Espaçamento de texto que a WCAG 1.4.12 manda suportar. */
const spaceText = (page: Page) =>
  page.evaluate(() => {
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      element.style.setProperty('letter-spacing', '0.12em', 'important');
      element.style.setProperty('word-spacing', '0.16em', 'important');
      element.style.setProperty('line-height', '1.5', 'important');
    }
  });

test('a palavra escrita no gargalo cabe no bloco em toda largura, nos dois idiomas', async ({ page }) => {
  const overflow = () =>
    page.locator('flow-bench li[data-jam="true"]').evaluate((item) => {
      const range = document.createRange();
      range.selectNodeContents(item.querySelector('.jam')!);
      const text = range.getBoundingClientRect();
      const block = item.querySelector('.block')!.getBoundingClientRect();
      return Math.max(
        block.left - text.left,
        text.right - block.right,
        block.top - text.top,
        text.bottom - block.bottom,
      );
    });
  for (const path of ['/', '/en/']) {
    for (const width of [320, ...WIDTHS, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(await overflow(), `${path} em ${width}px`).toBeLessThanOrEqual(0.5);
    }
  }
  // Só em português: a 320px com o espaçamento ampliado, “bottleneck” ainda passa do bloco.
  await page.goto('/');
  await page.setViewportSize({ width: 320, height: 800 });
  await spaceText(page);
  expect(await overflow(), '320px com texto espaçado').toBeLessThanOrEqual(0.5);
});

test('o nome não é cortado quando a pessoa aumenta o espaçamento do texto', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  const centers = () =>
    page.locator('.letter').evaluateAll((letters) =>
      letters.map((letter) => {
        const range = document.createRange();
        range.selectNodeContents(letter);
        const { top, bottom } = range.getBoundingClientRect();
        return (top + bottom) / 2 - document.querySelector('.band')!.getBoundingClientRect().top;
      }),
    );
  const before = await centers();
  await spaceText(page);
  (await centers()).forEach((center, i) => expect(Math.abs(center - before[i]!)).toBeLessThan(1));
});

test('sem rolagem horizontal com o espaçamento de texto ampliado em 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await spaceText(page);
  for (const summary of await page.locator('.others summary').all()) await summary.press('Enter');
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('h1, h2, h3, h4, p, li, a, button, summary, label, dt, dd')]
      .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
      .map((element) => element.outerHTML.slice(0, 90)),
  );
  expect(wide).toEqual([]);
  expect(await noOverflow(page)).toBe(true);
});

test('com a fonte padrão do navegador em 32px, nada transborda nem se cobre', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const session = await page.context().newCDPSession(page);
  await session.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await page.goto('/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
  expect(await noOverflow(page)).toBe(true);
  const covered = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('body > header a, body > header button, flow-bench .name')]
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return { text: element.textContent!.trim(), box: range.getBoundingClientRect() };
      });
    return boxes.flatMap(({ text, box }, i) =>
      boxes
        .slice(i + 1)
        .filter(
          (other) =>
            box.left < other.box.right - 1 &&
            other.box.left < box.right - 1 &&
            box.top < other.box.bottom - 1 &&
            other.box.top < box.bottom - 1,
        )
        .map((other) => `${text} / ${other.text}`),
    );
  });
  expect(covered).toEqual([]);
});

test('o cabeçalho segue a grade: uma linha no desktop, no máximo duas no celular', async ({ page }) => {
  const rows = () =>
    page
      .locator('body > header :is(a, button):visible')
      .evaluateAll(
        (elements) =>
          new Set(elements.map((element) => Math.round(element.getBoundingClientRect().bottom / 12))).size,
      );
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    expect(await rows()).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const edges = await page.evaluate(() => {
    const text = (selector: string) => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(selector)!);
      return range.getBoundingClientRect();
    };
    const header = document.querySelector('body > header')!.getBoundingClientRect();
    const [toggle, link] = [text('body > header motion-toggle button'), text('body > header li a')];
    return { margin: header.right - toggle.right, baseline: toggle.bottom - link.bottom };
  });
  expect(Math.abs(edges.margin)).toBeLessThan(1.5);
  expect(Math.abs(edges.baseline)).toBeLessThan(1.5);
});

test('os títulos funcionam onde o texto alternativo de content não existe', async ({ page, request }) => {
  await page.goto('/');
  const sheets = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')!));
  const css = (await Promise.all(sheets.map(async (href) => (await request.get(href)).text()))).join('');
  expect(css).toMatch(/content:\s*attr\(data-word\);\s*content:\s*attr\(data-word\)\s*\/\s*(""|'')/);
});

test('o contato repete as seções e leva de volta ao topo', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('navigation', { name: 'Seções, no fim da página' });
  await expect(footer.getByRole('link')).toHaveCount(
    (await page.locator('header nav a[href^="#"]').count()) + 1,
  );
  await footer.getByRole('link', { name: 'Voltar ao topo' }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(5);
});

/** Clica no link e devolve as posições de rolagem distintas, quadro a quadro, até a página parar. */
const scrollPath = async (page: Page, link: Locator) => {
  const path = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const seen = [scrollY];
        let still = 0;
        const watch = () => {
          if (scrollY === seen.at(-1)) still += seen.length > 1 ? 1 : 0;
          else {
            seen.push(scrollY);
            still = 0;
          }
          if (still > 20) resolve(seen);
          else requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
      }),
  );
  await link.click();
  return path;
};

test('o menu rola até a seção em vez de saltar, na ida e na volta', async ({ page }) => {
  await page.goto('/');
  const down = await scrollPath(page, page.locator('header nav').getByRole('link', { name: 'Projetos' }));
  expect(down.length).toBeGreaterThan(10);
  expect(down).toEqual([...down].sort((a, b) => a - b));
  const top = await page.locator('#projetos').evaluate((section) => section.getBoundingClientRect().top);
  expect(Math.abs(top)).toBeLessThan(2);

  await page.locator('#contato').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
  const up = await scrollPath(page, page.getByRole('link', { name: 'Voltar ao topo' }));
  expect(up.length).toBeGreaterThan(10);
  expect(up.at(-1)).toBe(0);
});

test('com o movimento pausado, o menu vai direto à seção', async ({ page }) => {
  await page.goto('/');
  await page.locator('header').getByRole('button', { name: 'Pausar movimento' }).click();
  const path = await scrollPath(page, page.locator('header nav').getByRole('link', { name: 'Projetos' }));
  expect(path).toHaveLength(2);
});

test.describe('movimento reduzido no sistema', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('o menu vai direto à seção', async ({ page }) => {
    await page.goto('/');
    const path = await scrollPath(page, page.locator('header nav').getByRole('link', { name: 'Projetos' }));
    expect(path).toHaveLength(2);
  });
});

test('a navegação leva a cada seção', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('nav a[href^="#"]');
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
    await expect(page.locator('flow-webhook li')).toHaveCount(2);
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

test('sem acesso à área de transferência, deixa o e-mail selecionado', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, 'clipboard'));
  const errors = collectErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copiar e-mail' }).click();
  await expect(page.getByRole('button', { name: 'E-mail selecionado, é só copiar' })).toBeVisible();
  expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe('juan.henrique.paes@gmail.com');
  expect(errors).toEqual([]);
});

test('sem canvas 2D, a fila estática continua e nada quebra', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page.locator('.still.for-wide')).toBeVisible();
  await expect(page.locator('flow-bench .still').nth(1)).toBeVisible();
  await page.getByRole('button', { name: 'Reforçar código' }).click();
  await scrollThrough(page);
  expect(errors).toEqual([]);
});

for (const [path, notice] of [
  ['/', '(abre em nova aba)'],
  ['/en/', '(opens in a new tab)'],
] as const) {
  test(`só os links que saem do site abrem em nova aba, e avisam, em ${path}`, async ({ page }) => {
    await page.goto(path);
    const outside = page.locator('a[href^="https://"]');
    expect(await outside.count()).toBeGreaterThan(8);
    for (const link of await outside.all()) {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noopener noreferrer/);
      await expect(link).toContainText(notice);
    }
    await expect(page.locator('a[target="_blank"]:not([href^="https://"])')).toHaveCount(0);
  });
}
