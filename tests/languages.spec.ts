import { expect, test } from '@playwright/test';
import { pageRoutes, routes } from '../src/lib/routes';
import { PAGES_EN } from './site';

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

for (const path of PAGES_EN) {
  test(`em inglês, ${path} não deixa texto em português, nem depois de usar as demonstrações`, async ({
    page,
  }) => {
    await page.goto(path);
    if (path === pageRoutes.night.en) {
      // A noite troca de tela ao clicar no primeiro botão: percorre a sala das 14h até o resultado.
      await page.locator('[data-enter="silent"]').click();
      await page.locator('[data-build]').click();
      await page.locator('[data-piece="replicas"]').click();
      await page.locator('.opening[data-slot="app"]').click();
      await page.locator('[data-test]').click();
      await page.locator('[data-skip]').click();
    } else {
      await page
        .locator('details')
        .evaluateAll((all) => all.forEach((item) => ((item as HTMLDetailsElement).open = true)));
      for (const button of await page.locator('main button:visible:enabled').all()) {
        // Uma escolha pode desabilitar as outras: clica só no que continua disponível.
        if (await button.isEnabled()) await button.click();
      }
      for (const slider of await page.locator('main input[type="range"]').all())
        await slider.press('ArrowRight');
    }
    const words = await page.evaluate(() => {
      const attributes = [...document.querySelectorAll('[aria-label], [aria-valuetext]')].map(
        (element) =>
          `${element.getAttribute('aria-label') ?? ''} ${element.getAttribute('aria-valuetext') ?? ''}`,
      );
      return `${document.title}\n${document.body.innerText}\n${attributes.join('\n')}`;
    });
    const left = words
      .replace(SAME, '')
      .match(/[^\n]*(?:[áàâãéêíóôõúç]| (?:não|para|uma|dos|das|pelo|com) )[^\n]*/gi);
    expect(left).toBeNull();
  });
}

test('as duas versões têm a mesma estrutura', async ({ page }) => {
  const outline = async (path: string) => {
    await page.goto(path);
    return page.evaluate(() => ({
      sections: [...document.querySelectorAll('main section')].map(({ id }) => id),
      links: [...document.querySelectorAll('main a')].length,
      counts: ['h1', 'h2', 'h3', 'h4', 'p', 'button', 'input', 'svg'].map(
        (tag) => document.querySelectorAll(tag).length,
      ),
    }));
  };
  for (const { pt, en } of routes) expect(await outline(en), en).toEqual(await outline(pt));
});

test('buscadores e redes encontram as duas versões de cada página', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const route of routes) {
    for (const [lang, image] of [
      ['pt', '/og.png'],
      ['en', '/og-en.png'],
    ] as const) {
      await page.goto(route[lang]);
      const url = `https://juanpaes.pages.dev${route[lang]}`;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
      for (const [tag, other] of [
        ['pt-BR', route.pt],
        ['en', route.en],
      ]) {
        await expect(page.locator(`link[hreflang="${tag}"]`)).toHaveAttribute(
          'href',
          `https://juanpaes.pages.dev${other}`,
        );
      }
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        new RegExp(`${image}$`),
      );
      expect((await request.get(image)).ok()).toBe(true);
      expect(sitemap).toContain(`<loc>${url}</loc>`);
    }
  }
});

for (const width of [360, 768, 1024, 1440]) {
  test(`em inglês, nada passa da largura da tela em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of PAGES_EN) {
      await page.goto(path);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        path,
      ).toBeLessThanOrEqual(0);
    }
  });
}
