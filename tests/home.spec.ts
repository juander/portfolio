import { expect, test, type Page } from '@playwright/test';
import { contentFor } from '../src/content';
import { caseRoute, pageRoutes, projectRoute } from '../src/lib/routes';
import { PAGES } from './site';
import { isMoving } from './support';

/** Palavras que a pessoa vê: sem o que é só para leitor de tela nem o código escondido sob a cortina. */
const words = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('main')!.cloneNode(true) as HTMLElement;
    document.body.append(main);
    main.querySelectorAll('.sr-only, [inert], script, style, svg').forEach((element) => element.remove());
    const count = main.innerText.split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word)).length;
    main.remove();
    return count;
  });

for (const path of ['/', '/en/']) {
  for (const [width, height, screens] of [
    [1440, 900, 7],
    [390, 844, 10],
  ] as const) {
    test(`a inicial ${path} é curta: até ${screens} telas em ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.body.scrollHeight / innerHeight)).toBeLessThanOrEqual(
        screens,
      );
      expect(await words(page)).toBeLessThanOrEqual(800);
    });
  }
}

test('as âncoras antigas continuam levando a algum lugar', async ({ page }) => {
  await page.goto('/');
  for (const id of [
    'topo',
    'conteudo',
    'metodo',
    'trabalho',
    'noite',
    'ia',
    'projetos',
    'fundamentos',
    'contato',
  ]) {
    await expect(page.locator(`#${id}`), id).toHaveCount(1);
  }
  for (const { id } of contentFor('pt').projects) await expect(page.locator(`#${id}`), id).toHaveCount(1);
});

test('o menu lista as seções e as duas páginas, e a IA vem antes dos projetos', async ({ page }) => {
  await page.goto('/');
  const labels = await page.locator('header nav li:not(.language, .motion) a').allTextContents();
  expect(labels.map((label) => label.trim())).toEqual([
    'Trabalho',
    'Projetos',
    'IA e agentes',
    'Sobre',
    'Contato',
    'Sala de guerra',
  ]);
  const ids = await page.locator('main > section[id]').evaluateAll((all) => all.map(({ id }) => id));
  expect(ids).toEqual(['metodo', 'trabalho', 'ia', 'projetos', 'noite', 'fundamentos', 'contato']);
});

test('cada caso é uma linha com um link só, e a linha inteira é clicável', async ({ page }) => {
  await page.goto('/');
  const { cases } = contentFor('pt');
  for (const { id, title, teaser } of cases) {
    const row = page.locator(`#caso-${id}`);
    await expect(row.getByRole('link')).toHaveCount(1);
    await expect(row.getByRole('link', { name: title, exact: true })).toHaveAttribute(
      'href',
      caseRoute(id).pt,
    );
    await expect(row).toContainText(teaser);
  }
  const { id, teaser } = cases[2]!;
  await page.getByText(teaser).scrollIntoViewIfNeeded();
  const box = (await page.getByText(teaser).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(caseRoute(id).pt);
});

test('cada projeto leva à sua página, e há uma porta para cada resumo', async ({ page }) => {
  await page.goto('/');
  for (const { id, name } of contentFor('pt').projects) {
    await expect(page.locator(`#${id}`).getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      projectRoute(id).pt,
    );
  }
  for (const [section, href] of [
    ['#trabalho', pageRoutes.work.pt],
    ['#ia', pageRoutes.ai.pt],
    ['#fundamentos', pageRoutes.about.pt],
    ['#noite', pageRoutes.night.pt],
  ]) {
    await expect(page.locator(`${section} a[href="${href}"]`)).toHaveCount(1);
  }
});

test('largura é atenção: o nome alarga no ponteiro e no foco sem mudar a altura da linha', async ({
  page,
}) => {
  await page.goto('/');
  const row = page.locator('#caso-saga');
  await row.scrollIntoViewIfNeeded();
  const look = () =>
    row.evaluate((item) => {
      const name = item.querySelector('.name')!;
      return { height: item.getBoundingClientRect().height, width: name.getBoundingClientRect().width };
    });
  const rest = await look();
  await row.hover();
  await expect.poll(async () => (await look()).width).toBeGreaterThan(rest.width * 1.1);
  expect((await look()).height).toBe(rest.height);
  await page.mouse.move(2, 2);
  await expect.poll(async () => (await look()).width).toBeCloseTo(rest.width, 0);
  await row.getByRole('link').focus();
  await expect.poll(async () => (await look()).width).toBeGreaterThan(rest.width * 1.1);
});

test('o túnel do convite anda só enquanto é visto e para com o movimento pausado', async ({ page }) => {
  await page.goto('/');
  const tunnel = page.locator('flow-tunnel');
  await expect(tunnel).toHaveCSS('view-transition-name', 'tunel');
  await tunnel.scrollIntoViewIfNeeded();
  const canvas = tunnel.locator('canvas');
  expect(await isMoving(canvas)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(200);
  expect(await isMoving(canvas)).toBe(false);
  await page.locator('header').getByRole('button', { name: 'Pausar movimento' }).click();
  await tunnel.scrollIntoViewIfNeeded();
  expect(await isMoving(canvas)).toBe(false);
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('o túnel aparece parado e o convite continua um link', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('flow-tunnel > svg')).toBeVisible();
    await expect(page.locator('flow-tunnel canvas')).toBeHidden();
    expect(await page.locator('flow-tunnel > svg rect.frame').count()).toBeGreaterThan(6);
    await expect(page.getByRole('link', { name: /Assumir o plantão/ })).toBeVisible();
  });
});

/** Soma dos scripts da página depois de comprimidos, como o servidor os envia. */
const scriptWeight = (page: Page) =>
  page.evaluate(async () => {
    const urls = performance
      .getEntriesByType('resource')
      .map(({ name }) => name)
      .filter((name) => name.endsWith('.js'));
    const sizes = await Promise.all(
      urls.map(async (url) => {
        const { body } = await fetch(url);
        const packed = body!.pipeThrough(new CompressionStream('gzip'));
        return (await new Response(packed).arrayBuffer()).byteLength;
      }),
    );
    return sizes.reduce((sum, size) => sum + size, 0);
  });

for (const path of PAGES) {
  test(`até 30 KB de JavaScript comprimido em ${path}`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'networkidle' });
    const bytes = await scriptWeight(page);
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(30 * 1024);
  });
}

test('casos, projetos e fundamentos parecem links em repouso, sem ponteiro', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const row of ['#caso-saga', '#fitcore', '#fundamentos']) {
    await expect(page.locator(`${row} .name`).first(), row).toHaveCSS('text-decoration-line', 'underline');
  }
  await expect(page.locator('#trabalho')).toContainText(
    'Cada caso tem uma demonstração para testar a decisão.',
  );
  await expect(page.locator('#fundamentos .line')).toContainText('onde cada disciplina apareceu');
});

for (const [width, height] of [
  [390, 844],
  [360, 740],
] as const) {
  test(`em ${width}x${height}, a frase do nome muda à vista de quem toca numa letra`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const phrase = page.locator('flow-name .jam');
    await expect(phrase).toBeInViewport({ ratio: 1 });
    const [band, jam, lead] = await Promise.all(
      ['.band', '.jam', '.lead'].map(
        async (part) => (await page.locator(`flow-name ${part}`).boundingBox())!,
      ),
    );
    expect(jam!.y).toBeGreaterThanOrEqual(band!.y + band!.height);
    expect(jam!.y + jam!.height).toBeLessThanOrEqual(lead!.y);
  });
}

test('na inicial, nenhuma seção encosta em outra do mesmo tom', async ({ page }) => {
  await page.goto('/');
  const tones = await page
    .locator('main > section[data-tone]')
    .evaluateAll((sections) => sections.map((section) => section.getAttribute('data-tone')));
  expect(tones).toEqual(['paper', 'ink', 'paper', 'ink', 'gray', 'ink', 'paper', 'ink']);
});

test('páginas internas compartilham tom do cabeçalho, volta ao início e navegação anterior', async ({
  page,
}) => {
  for (const [path, tone] of [
    ['/ia/', 'ink'],
    ['/sobre/', 'ink'],
    ['/projetos/fitcore/', 'gray'],
    ['/trabalho/', 'paper'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('body'), path).toHaveAttribute('data-tone', tone);
  }
  await page.goto('/trabalho/');
  await expect(page.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/#trabalho');

  await page.goto('/casos/saga/');
  await expect(page.locator('.story')).toContainText('Engenheiro de software back-end, Empresa de software.');
  await expect(page.locator('.previous a')).toHaveAttribute('href', '/casos/strangler/');

  await page.goto('/en/cases/saga/');
  await expect(page.locator('.story')).toContainText('Back-end software engineer, Software company.');
  await expect(page.locator('.previous a')).toHaveAttribute('href', '/en/cases/strangler/');
});
