import { expect, test, type Page } from '@playwright/test';
import { contentFor } from '../src/content';
import { caseRoute, home, pageRoutes, projectRoute, routes } from '../src/lib/routes';
import { PAGES, PAGES_EN, PAGES_PT } from './site';

/** O texto de uma página, com os detalhes abertos e os espaços normalizados. */
const textOf = async (page: Page, path: string) => {
  await page.goto(path);
  return page.evaluate(() => {
    document.querySelectorAll('details').forEach((item) => (item.open = true));
    return document.querySelector('main')!.textContent!.replace(/\s+/g, ' ');
  });
};

for (const [lang, paths] of [
  ['pt', PAGES_PT],
  ['en', PAGES_EN],
] as const) {
  test(`nenhum texto do site se perdeu (${lang})`, async ({ page }) => {
    let everything = '';
    for (const path of paths) everything += ` ${await textOf(page, path)}`;
    const { aiEvidence, aiIntro, education, experiences, fundamentals, fundamentalsIntro, method, projects } =
      contentFor(lang);
    const expected = [
      aiIntro,
      fundamentalsIntro,
      method.lead,
      method.paragraphs[0]!,
      ...method.questions.flatMap(({ question, why }) => [question, why]),
      ...experiences.flatMap(({ brief, summary, highlights }) => [
        brief,
        summary,
        ...highlights.flatMap(({ title, paragraphs, teaser, cost }) => [
          title,
          ...paragraphs,
          ...(teaser ? [teaser] : []),
          ...(cost ? [cost] : []),
        ]),
      ]),
      ...aiEvidence.flatMap(({ level, title, paragraphs }) => [level, title, ...paragraphs]),
      ...projects.flatMap(({ name, summary, problem, contribution, decisions, outcome }) => [
        name,
        summary,
        problem,
        contribution,
        ...decisions,
        ...(outcome ? [outcome] : []),
      ]),
      ...fundamentals.flatMap(({ name, where }) => [name, where]),
      education.course,
      education.institution,
      ...education.notes,
    ];
    const missing = expected.filter((text) => !everything.includes(text.replace(/\s+/g, ' ')));
    expect(missing).toEqual([]);
  });
}

for (const lang of ['pt', 'en'] as const) {
  const { cases, pages, projects, ui } = contentFor(lang);

  test(`cada caso tem volta, posição, demonstração na primeira tela e um próximo (${lang})`, async ({
    page,
  }) => {
    for (const [index, { id, title, teaser, cost }] of cases.entries()) {
      await page.goto(caseRoute(id)[lang]);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.getByRole('link', { name: ui.backToWork })).toHaveAttribute(
        'href',
        `${home[lang]}#caso-${id}`,
      );
      await expect(page.locator('main')).toContainText(ui.position(index + 1, cases.length));
      await expect(page.locator('main')).toContainText(teaser);
      await expect(page.locator('main')).toContainText(cost);
      const top = await page.locator('.exhibit').evaluate((element) => element.getBoundingClientRect().top);
      expect(top, id).toBeLessThan(450);
      const next = cases[index + 1];
      const link = next
        ? { name: next.title, href: caseRoute(next.id)[lang] }
        : { name: pages.night.heading, href: pageRoutes.night[lang] };
      await expect(
        page.locator('main .names').getByRole('link', { name: link.name, exact: true }),
      ).toHaveAttribute('href', link.href);
    }
  });

  test(`cada projeto tem volta, posição e o próximo (${lang})`, async ({ page }) => {
    for (const [index, { id, name }] of projects.entries()) {
      await page.goto(projectRoute(id)[lang]);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
      await expect(page.getByRole('link', { name: ui.backToProjects })).toHaveAttribute(
        'href',
        `${home[lang]}#${id}`,
      );
      await expect(page.locator('main')).toContainText(ui.position(index + 1, projects.length));
      await expect(page.locator('flow-topology')).toHaveCount(id === 'fitcore' ? 1 : 0);
      const next = projects[(index + 1) % projects.length]!;
      await expect(
        page.locator('main .names').getByRole('link', { name: next.name, exact: true }),
      ).toHaveAttribute('href', projectRoute(next.id)[lang]);
    }
  });
}

test('toda página leva à equivalente no outro idioma e marca o item do menu', async ({ page }) => {
  for (const route of routes.slice(1)) {
    const night = route === pageRoutes.night;
    for (const [lang, other] of [
      ['pt', 'en'],
      ['en', 'pt'],
    ] as const) {
      await page.goto(route[lang]);
      await expect(page.locator('header a[hreflang]')).toHaveAttribute('href', route[other]);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      if (night) {
        // A noite não tem cabeçalho nem contato do site; leva de volta ao convite na home.
        await expect(page.locator('flow-night')).toHaveCount(1);
        await expect(page.locator('header a[href$="#noite"]')).toHaveCount(1);
        continue;
      }
      await expect(page.locator('header nav [aria-current]')).toHaveCount(1);
      await expect(page.locator('main #contato')).toHaveCount(1);
    }
  }
});

test('os nomes de transição são únicos em cada página', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .map((element) => getComputedStyle(element).viewTransitionName)
        .filter((name) => name && name !== 'none'),
    );
    expect(names, path).toEqual([...new Set(names)]);
  }
});

/** A troca só anima se a página de origem já foi pintada. */
const painted = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/** Registra, na página que chega, se a troca animou e quais nomes viajaram. */
const watchReveal = (page: Page) =>
  page.addInitScript(() => {
    addEventListener('pagereveal', (event) => {
      const transition = (event as PageRevealEvent).viewTransition;
      if (!transition) return;
      transition.ready.then(
        () => {
          const names = [...document.querySelectorAll<HTMLElement>('[data-nome]')]
            .map((element) => element.style.viewTransitionName)
            .filter((name) => name !== 'none');
          sessionStorage.setItem('troca', names.join());
        },
        () => sessionStorage.setItem('troca', 'direta'),
      );
    });
  });
const swap = (page: Page) => page.evaluate(() => sessionStorage.getItem('troca'));

test('o nome escolhido viaja até o título, e a volta devolve a mesma rolagem', async ({ page }) => {
  await watchReveal(page);
  await page.goto('/');
  const link = page.locator('#caso-saga a');
  await link.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await painted(page);
  await link.click();
  await expect(page).toHaveURL(caseRoute('saga').pt);
  await expect.poll(() => swap(page)).toBe('caso-saga');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('view-transition-name', 'caso-saga');

  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
  await expect.poll(() => swap(page)).toBe('caso-saga');
});

test('de um caso ao próximo, é o nome do próximo que vira o título', async ({ page }) => {
  await watchReveal(page);
  await page.goto(caseRoute('saga').pt);
  const { cases } = contentFor('pt');
  const next = cases[cases.findIndex(({ id }) => id === 'saga') + 1]!;
  await page.locator('main .names').scrollIntoViewIfNeeded();
  await painted(page);
  await page.locator('main').getByRole('link', { name: next.title, exact: true }).click();
  await expect.poll(() => swap(page)).toBe(`caso-${next.id}`);
});

test('com o movimento pausado, a troca é direta e a página nova já nasce parada', async ({ page }) => {
  await watchReveal(page);
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  // Sem os módulos, só o script do topo pode marcar a página como parada.
  await page.route('**/_astro/*.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-still', '');
  await page.locator('#caso-saga a').click();
  await expect(page).toHaveURL(caseRoute('saga').pt);
  await expect(page.locator('html')).toHaveAttribute('data-still', '');
  await page.waitForTimeout(300);
  expect(await swap(page)).not.toBe('caso-saga');
});

test('a malha de fundo passa atrás do conteúdo em toda página', async ({ page }) => {
  // A noite não tem a malha do site: o túnel próprio fica em camada de fundo com z-index negativo.
  for (const path of PAGES_PT.filter((other) => other !== pageRoutes.night.pt)) {
    await page.goto(path);
    // A malha é posicionada: só fica atrás do que também é.
    const above = await page.evaluate(() =>
      [...document.querySelectorAll('main :is(h1, h2, h3, p, li, dt, dd, button)')]
        .filter((element) => {
          for (let around: Element | null = element; around && around.localName !== 'main';) {
            if (getComputedStyle(around).position !== 'static') return false;
            around = around.parentElement;
          }
          return true;
        })
        .map((element) => element.outerHTML.slice(0, 60)),
    );
    expect(above, path).toEqual([]);
  }
});

test('numa página interna, “Contato” desce até o contato da própria página', async ({ page }) => {
  await page.goto('/casos/saga/');
  await page.locator('header nav').getByRole('link', { name: 'Contato' }).click();
  await expect(page).toHaveURL(/\/casos\/saga\/#contato$/);
  await expect(page.locator('#contato')).toBeInViewport();
});

for (const width of [360, 390]) {
  test(`no celular, o nome no topo da página interna leva à inicial, em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/casos/saga/');
    expect((await page.locator('body > header').boundingBox())!.height).toBeLessThan(112);
    const brand = (await page.locator('.brand').boundingBox())!;
    const first = (await page.locator('header nav a').first().boundingBox())!;
    expect(first.x - (brand.x + brand.width)).toBeGreaterThan(12);
    await page.locator('body > header').getByRole('link', { name: 'Juan Paes' }).click();
    await expect(page).toHaveURL(/\/$/);
  });
}

test('em /ia/, o caso citado leva à Saga, nos dois idiomas', async ({ page }) => {
  for (const [path, name, href] of [
    [pageRoutes.ai.pt, 'o caso contado em Trabalho', caseRoute('saga').pt],
    [pageRoutes.ai.en, 'the case told under Work', caseRoute('saga').en],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('link', { name })).toHaveAttribute('href', href);
  }
});

test('o rodapé não tem link para a própria seção de contato', async ({ page }) => {
  for (const path of ['/', '/en/', '/casos/saga/']) {
    await page.goto(path);
    await expect(page.locator('#contato nav a[href$="#contato"]'), path).toHaveCount(0);
  }
});

for (const path of ['/', '/en/', '/casos/saga/', '/en/cases/saga/']) {
  test(`em 360px o menu de ${path} diz o que pausa e segue em duas linhas`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const toggle = page.locator('header motion-toggle');
    const object = toggle.locator('.object');
    const height = () => page.locator('body > header').evaluate((header) => header.clientHeight);
    const before = await height();
    // Duas linhas de 44px e o respiro; a terceira passaria de 140.
    expect(before).toBeLessThan(120);
    for (let i = 0; i < 2; i++) {
      await expect(object).toBeVisible();
      expect((await object.boundingBox())!.width).toBeGreaterThan(40);
      await toggle.getByRole('button').click();
      expect(await height()).toBe(before);
    }
  });
}

test('transições entre tons opostos usam varredura clip-path e não passam o fundo por cinza', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const cdp = await page.context().newCDPSession(page);
  const blank = await page.context().newPage();
  await page.bringToFront();

  const sampleMidGray = async (fromPath: string, clickSelector: string) => {
    await page.goto(fromPath);
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.15 });
    const nav = page.waitForNavigation();
    await page.locator(clickSelector).first().click();
    await nav;
    // Amostra o quadro no meio da transição (com 0.15x, 260ms viram ~1.7s).
    await page.waitForTimeout(350);
    const wipeActive = await page.evaluate(() => document.documentElement.hasAttribute('data-vt-wipe'));
    const shot = await page.screenshot({ type: 'png' });
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
    // Decodifica o PNG em um canvas numa aba vazia (a CSP do site publicado barra `data:`) para medir quantos pixels de fundo viraram cinza médio (40..210).
    const grayShare = await blank.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 100;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 160, 100);
      const { data } = ctx.getImageData(0, 0, 160, 100);
      let mid = 0;
      let total = 0;
      for (let i = 0; i < data.length; i += 4) {
        const v = data[i]!;
        total += 1;
        if (v >= 45 && v <= 205) mid += 1;
      }
      return mid / total;
    }, shot.toString('base64'));
    return { wipeActive, grayShare };
  };

  // 1. /ia/ (ink) -> /casos/saga/ (paper)
  const iaToSaga = await sampleMidGray('/ia/', 'main a[href="/casos/saga/"]');
  expect(iaToSaga.wipeActive).toBe(true);
  expect(iaToSaga.grayShare, '/ia/ -> /casos/saga/ não vira cinza chapado').toBeLessThan(0.25);

  // 2. /sala-de-guerra/ (ink) -> /#noite
  const tunnelOut = await sampleMidGray('/sala-de-guerra/', 'header a[href$="#noite"]');
  expect(tunnelOut.wipeActive).toBe(true);
  expect(tunnelOut.grayShare, '/sala-de-guerra/ -> /#noite não vira cinza').toBeLessThan(0.25);
});

/*
  Numa folha externa, o Chrome às vezes decide a troca antes de aplicar a regra ("opt-in disabled") e a página
  pula sem animar, sobretudo ao voltar e entrar de novo.
*/
test('a adesão à troca de página vem no HTML, antes das folhas', async ({ request }) => {
  for (const path of ['/', '/casos/webhook/', '/projetos/fitcore/', '/sala-de-guerra/', '/sobre/', '/en/']) {
    const html = await (await request.get(path)).text();
    const inline = /<style>([^<]*@view-transition[^<]*)<\/style>/.exec(html);
    expect(inline, path).not.toBeNull();
    expect(inline!.index, path).toBeLessThan(html.indexOf('rel="stylesheet"'));
  }
});

test('a entrada no túnel cresce na inicial, sem congelar, e a outra página começa do mesmo desenho', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const door = page.locator('#noite [data-door]');
  await door.scrollIntoViewIfNeeded();
  // A outra página é adiantada quando o convite aparece.
  await expect(page.locator('head link[rel="prefetch"][href$="/sala-de-guerra/"]')).toHaveCount(1);
  await expect.poll(() => page.locator('head link[rel="prefetch"][href$=".css"]').count()).toBeGreaterThan(2);
  await page.evaluate(() =>
    addEventListener('pageswap', () =>
      localStorage.setItem('teste-boca', String(document.querySelectorAll('[data-mouth]').length)),
    ),
  );
  await door.click();
  await expect(page.locator('[data-mouth]')).toBeVisible();
  await page.waitForURL('**/sala-de-guerra/');
  expect(await page.evaluate(() => localStorage.getItem('teste-boca'))).toBe('1');
  await expect(page.locator('html')).toHaveAttribute('data-entrada', '');
  await expect(page.locator('html')).not.toHaveAttribute('data-entrada', { timeout: 4000 });
  await expect(page.locator('[data-enter="silent"]')).toBeVisible();

  // Voltar não deixa a boca aberta por cima, e entrar de novo funciona igual.
  await page.goBack();
  await expect(page.locator('[data-mouth]')).toHaveCount(0);
  await door.click();
  await page.waitForURL('**/sala-de-guerra/');
  await expect(page.locator('html')).not.toHaveAttribute('data-entrada', { timeout: 4000 });

  // Aberta direto, a página não espera viagem nenhuma.
  await page.reload();
  await expect(page.locator('html')).not.toHaveAttribute('data-entrada');
});

test('com o movimento pausado, o convite troca de página direto', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  await page.goto('/');
  await page.locator('#noite [data-door]').click();
  await page.waitForURL('**/sala-de-guerra/');
  await expect(page.locator('html')).not.toHaveAttribute('data-entrada');
  await expect(page.locator('[data-enter="silent"]')).toBeVisible();
});

for (const [path, name] of [
  ['/', 'Sala de guerra'],
  ['/en/about/', 'War room'],
] as const) {
  test(`o item do menu também abre o túnel (${path})`, async ({ page }) => {
    await page.goto(path);
    const link = page.getByRole('banner').getByRole('link', { name });
    await link.click();
    await expect(page.locator('[data-mouth]')).toBeVisible();
    await page.waitForURL(/sala-de-guerra|war-room/);
    await expect(page.locator('html')).toHaveAttribute('data-entrada', '');
    await expect(page.locator('html')).not.toHaveAttribute('data-entrada', { timeout: 4000 });
  });
}
