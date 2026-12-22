import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

/** Quadro a quadro: a rolagem e se o conteúdo estava à vista. */
const watchTravel = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ y: number; seen: number }[]>((resolve) => {
        const frames: { y: number; seen: number }[] = [];
        const main = document.querySelector('main')!;
        const start = performance.now();
        const watch = () => {
          frames.push({ y: scrollY, seen: Number(getComputedStyle(main).opacity) });
          if (performance.now() - start < 2000) requestAnimationFrame(watch);
          else resolve(frames);
        };
        requestAnimationFrame(watch);
      }),
  );

test('um salto longo pelo menu não passa a página inteira na frente dos olhos', async ({ page }) => {
  const travel = watchTravel(page);
  await page.locator('header nav').getByRole('link', { name: 'Contato' }).click();
  const frames = await travel;
  const height = page.viewportSize()!.height;
  // Só conta o movimento que se vê: conteúdo à vista antes e depois do quadro.
  const moved = frames.slice(1).reduce((sum, { y, seen }, i) => {
    const before = frames[i]!;
    return sum + (Math.min(seen, before.seen) > 0.2 ? Math.abs(y - before.y) : 0);
  }, 0);
  expect(moved).toBeLessThan(height * 1.2);
  expect(frames.at(-1)!.seen).toBe(1);
  await expect(page.locator('#contato')).toBeInViewport();
  expect(new URL(page.url()).hash).toBe('#contato');
});

test('o menu some ao descer, volta ao subir e marca a seção atual', async ({ page }) => {
  const header = page.locator('body > header');
  const scrollTo = (selector: string, offset = 0) =>
    page.locator(selector).evaluate(
      (element, extra) =>
        window.scrollTo({
          top: element.getBoundingClientRect().top + scrollY + extra,
          behavior: 'instant',
        }),
      offset,
    );
  await scrollTo('#projetos', 400);
  await expect(header).not.toBeInViewport();
  await scrollTo('#projetos', 200);
  await expect(header).toBeInViewport({ ratio: 0.9 });
  await expect(header.getByRole('link', { name: 'Projetos' })).toHaveAttribute('aria-current', 'location');
  await expect(header.locator('[aria-current]')).toHaveCount(1);
});

test('trocar de idioma continua na mesma seção', async ({ page }) => {
  const header = page.locator('body > header');
  await page.locator('#projetos').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
  await expect(header).not.toBeInViewport();
  // Subir um pouco traz o menu de volta sem sair da seção.
  await page.evaluate(() => window.scrollBy({ top: 200, behavior: 'instant' }));
  await page.waitForTimeout(100);
  await page.evaluate(() => window.scrollBy({ top: -100, behavior: 'instant' }));
  await expect(header).toBeInViewport({ ratio: 0.9 });
  await expect(header.getByRole('link', { name: 'Projetos' })).toHaveAttribute('aria-current', 'location');
  await header.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/#projetos$/);
  await expect(page.locator('#projetos')).toBeInViewport();
});

test('abrir um projeto cresce aos poucos em vez de dar um tranco', async ({ page }) => {
  const item = page.locator('.others details').first();
  await item.scrollIntoViewIfNeeded();
  const heights = await item.evaluate(
    (details) =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = [];
        const start = performance.now();
        const watch = () => {
          seen.push(Math.round(details.getBoundingClientRect().height));
          if (performance.now() - start < 600) requestAnimationFrame(watch);
          else resolve(seen);
        };
        requestAnimationFrame(watch);
        details.querySelector('summary')!.click();
      }),
  );
  expect(new Set(heights).size).toBeGreaterThan(5);
});

for (const width of [1440, 900, 390]) {
  test(`o vigia não muda de altura em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const watch = page.locator('flow-watch');
    const height = () => watch.evaluate((element) => element.getBoundingClientRect().height);
    const before = await height();
    for (const name of ['Rodou', 'Falhou em parte', 'Falhou em parte', 'Deu erro', 'Travou no meio']) {
      await watch.getByRole('button', { name, exact: true }).click();
      expect(Math.abs((await height()) - before), name).toBeLessThan(1);
    }
  });
}

test.describe('malha de marcas no fundo', () => {
  const drawn = (page: Page) =>
    page.locator('flow-mesh canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  const moveOverMethod = async (page: Page) => {
    await page.locator('#metodo').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
    await page.mouse.move(400, 300);
    await page.mouse.move(440, 340, { steps: 5 });
  };

  test('se afasta do mouse', async ({ page }) => {
    const rest = await drawn(page);
    await moveOverMethod(page);
    await expect.poll(() => drawn(page)).not.toBe(rest);
  });

  test('aparece até o topo da tela, atrás do menu e do nome', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
    await page.reload();
    const bottom = await page
      .locator('main > section')
      .first()
      .evaluate((section) => section.getBoundingClientRect().bottom);
    const areas = {
      menu: { x: 300, y: 4, width: 200, height: 56 },
      abertura: { x: 900, y: Math.min(bottom, 900) - 70, width: 300, height: 64 },
    };
    const shots = () => Promise.all(Object.values(areas).map((clip) => page.screenshot({ clip })));
    const withMesh = await shots();
    await page.locator('flow-mesh').evaluate((mesh) => (mesh.style.visibility = 'hidden'));
    const without = await shots();
    Object.keys(areas).forEach((name, i) => expect(withMesh[i]!.equals(without[i]!), name).toBe(false));
  });

  test('fica parada com o movimento pausado', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
    await page.reload();
    const rest = await drawn(page);
    await moveOverMethod(page);
    await page.waitForTimeout(300);
    expect(await drawn(page)).toBe(rest);
  });
});
