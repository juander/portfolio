import { expect, test } from '@playwright/test';

/** Partes que não mudam de idioma: nomes próprios, instituições e endereços. */
const SAME = /Centro de Informática|Universidade Federal de Pernambuco|CInbora Transparecer|Português/g;

test('o link de idioma leva à outra versão e volta', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await page.locator('header').getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('Juan Paes, software engineer');
  await page.locator('header').getByRole('link', { name: 'Português' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
});

test('a versão em inglês não deixa texto em português, nem depois de usar as demonstrações', async ({
  page,
}) => {
  await page.goto('/en/');
  await page
    .locator('details')
    .evaluateAll((all) => all.forEach((item) => ((item as HTMLDetailsElement).open = true)));
  for (const button of await page.locator('main button:visible:enabled').all()) await button.click();
  for (const slider of await page.locator('main input[type="range"]').all()) await slider.press('ArrowRight');
  const words = await page.evaluate(() => {
    const attributes = [...document.querySelectorAll('[aria-label], [aria-valuetext]')].map(
      (element) =>
        `${element.getAttribute('aria-label') ?? ''} ${element.getAttribute('aria-valuetext') ?? ''}`,
    );
    return `${document.body.innerText}\n${attributes.join('\n')}`;
  });
  const left = words
    .replace(SAME, '')
    .match(/[^\n]*(?:[áàâãéêíóôõúç]| (?:não|para|uma|dos|das|pelo|com) )[^\n]*/gi);
  expect(left).toBeNull();
});

test('as duas versões têm a mesma estrutura', async ({ page }) => {
  const outline = async (path: string) => {
    await page.goto(path);
    return page.evaluate(() => ({
      sections: [...document.querySelectorAll('main section')].map(({ id }) => id),
      links: [...document.querySelectorAll('main a')].map((a) => a.getAttribute('href')),
      counts: ['h2', 'h3', 'h4', 'p', 'button', 'input', 'svg'].map(
        (tag) => document.querySelectorAll(tag).length,
      ),
    }));
  };
  const pt = await outline('/');
  expect(pt.sections).toEqual(['', 'metodo', 'trabalho', 'ia', 'projetos', 'fundamentos', 'contato']);
  expect(await outline('/en/')).toEqual(pt);
});

test('buscadores e redes encontram as duas versões', async ({ page, request }) => {
  for (const [path, image] of [
    ['/', '/og.png'],
    ['/en/', '/og-en.png'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://juanpaes.pages.dev${path}`,
    );
    await expect(page.locator('link[hreflang="pt-BR"]')).toHaveAttribute(
      'href',
      'https://juanpaes.pages.dev/',
    );
    await expect(page.locator('link[hreflang="en"]')).toHaveAttribute(
      'href',
      'https://juanpaes.pages.dev/en/',
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      new RegExp(`${image}$`),
    );
    expect((await request.get(image)).ok()).toBe(true);
  }
  expect(await (await request.get('/sitemap.xml')).text()).toContain('https://juanpaes.pages.dev/en/');
});

for (const width of [360, 768, 1024, 1440]) {
  test(`em inglês, nada passa da largura da tela em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/en/');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(0);
  });
}
