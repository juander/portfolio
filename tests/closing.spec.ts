import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { encode, type Choices } from '../src/experience/rules';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  pageErrors.set(page, list);
  page.on('pageerror', (error) => list.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') list.push(`console.error: ${message.text()}`);
  });
});
test.afterEach(({ page }) => {
  expect(pageErrors.get(page) ?? [], 'sem erros de página nem de console').toEqual([]);
});

const BEFORE_DOOR_MANY: Choices = {
  machine: ['replicas'],
  database: ['cache'],
  payment: ['breaker'],
  charge: ['key'],
  network: ['refuse'],
};

const BEFORE_DOOR_SINGLE: Choices = {
  machine: ['bigger'],
  database: ['connections'],
  payment: ['retry'],
  charge: ['key'],
  network: ['both'],
};

const HELD: Choices = { ...BEFORE_DOOR_MANY, door: ['waiting'] };

const DEGRADED: Choices = {
  machine: ['replicas'],
  database: ['cache'],
  payment: ['queue'],
  charge: ['key'],
  network: ['refuse'],
  door: ['machines'],
};

const FELL: Choices = { ...BEFORE_DOOR_SINGLE, door: ['open'] };

const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) => animation instanceof CSSTransition || animation.effect?.getTiming().iterations === 1,
        )
        .map((animation) => animation.finished.catch(() => null)),
    ),
  );

const violations = async (page: Page) => {
  await settled(page);
  return (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;
};

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const openAt = async (
  page: Page,
  stop: 'door' | 'opening' | 'report',
  choices: Choices,
  path = '/sala-de-guerra/',
) => {
  const code = encode(choices);
  const step = stop === 'report' ? 'result' : 'look';
  await page.goto(path);
  await page.evaluate((value) => {
    sessionStorage.setItem('noite', value);
  }, `${stop} ${step} ${code}`);
  await page.reload();
  await expect(page.locator(`[data-stop="${stop}"]`)).toBeVisible();
};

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

test('19h58: mostra 3x a carga, sem cronômetro, sem teste nem notas, e respeita recusa sem load balancer', async ({
  page,
}) => {
  await openAt(page, 'door', BEFORE_DOOR_SINGLE);
  const door = page.locator('[data-stop="door"]');
  await expect(door).toContainText('19h58');
  await expect(door).toContainText('Três vezes mais gente');
  await expect(door).toContainText('6.000 por segundo');
  await expect(door).toContainText('Sem tempo para testar');
  await expect(door.locator('[data-door-open]')).toBeDisabled();

  // Sem load balancer, "Subir mais dez máquinas" é recusada e explica o porquê.
  const machines = door.locator('[data-door-piece="machines"]');
  await expect(machines).toHaveAttribute('aria-disabled', 'true');
  await expect(machines).toContainText('Sem load balancer');

  // Notas conceituais não aparecem antes das 20h.
  await expect(door).not.toContainText('Thundering herd');
  await expect(door).not.toContainText('Admission control');

  // Escolhe "Abrir para todos" e abre as vendas.
  await door.locator('[data-door-piece="open"]').click();
  await expect(door.locator('[data-door-piece="open"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(door.locator('[data-door-open]')).toBeEnabled();
  await door.locator('[data-door-open]').click();

  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await expect(page.locator('[data-opening-skip]')).toBeVisible();
});

test('20h: botão "Ir para o resultado" sempre visível e pula direto ao relatório', async ({ page }) => {
  await openAt(page, 'opening', HELD);
  const opening = page.locator('[data-stop="opening"]');
  await expect(opening.locator('[data-opening-clock]')).toContainText('20h');
  await expect(opening.locator('[data-opening-skip]')).toBeVisible();
  await opening.locator('[data-opening-skip]').click();
  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  await expect(page.locator('[data-verdict-title]')).toHaveText('Aguentou');
});

test('um caminho por final: aguentou, degradou e caiu (com câmera parada no ponto que cedeu)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // 1. Aguentou
  await openAt(page, 'report', HELD);
  await expect(page.locator('[data-verdict-title]')).toHaveText('Aguentou');
  await expect(page.locator('[data-gave-way]')).toBeHidden();
  await expect(page.locator('[data-report-summary]')).toContainText('38.800');
  await expect(page.locator('[data-what-if]')).toBeVisible();

  // Detalhes fechados por padrão; abrem quando a pessoa pede (incluindo nota das 19h58).
  const details = page.locator('[data-report-details]');
  await expect(details).not.toHaveAttribute('open', '');
  await details.locator('summary').click();
  await expect(details).toHaveAttribute('open', '');
  await expect(page.locator('[data-door-note]')).toContainText('Admission control');

  // Links para os casos reais: Saga, webhook e locks.
  await expect(page.locator('[data-related-cases] a[href="/casos/saga/"]')).toBeVisible();
  await expect(page.locator('[data-related-cases] a[href="/casos/webhook/"]')).toBeVisible();
  await expect(page.locator('[data-related-cases] a[href="/casos/locks/"]')).toBeVisible();

  // 2. Degradou
  await page.evaluate((value) => sessionStorage.setItem('noite', value), `report result ${encode(DEGRADED)}`);
  await page.reload();
  await expect(page.locator('[data-verdict-title]')).toHaveText('Degradou');
  await expect(page.locator('[data-gave-way]')).toBeVisible();
  await expect(page.locator('[data-report-chain]')).toContainText(
    'Às 18h a chave resolveu a repetição, não o atraso',
  );

  // 3. Caiu: na simulação das 20h, a câmera para no nó que cedeu.
  await page.evaluate((value) => sessionStorage.setItem('noite', value), `opening look ${encode(FELL)}`);
  await page.reload();
  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await expect(page.locator('.opening-board[data-collapsed]')).toBeVisible({ timeout: 12_000 });
  await expect(page.locator('[data-closing-callout]')).toContainText('Aqui cedeu');
  // O relógio espera a pessoa ler o que cedeu.
  const fellAt = await page.locator('[data-opening-clock]').textContent();
  await page.waitForTimeout(7000);
  await expect(page.locator('.opening-board[data-collapsed]')).toBeVisible();
  await expect(page.locator('[data-opening-clock]')).toHaveText(fellAt!);
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('[data-opening-skip]')).toHaveText('Ir para o resultado');
  // A noite não acaba na queda: a câmera solta, o relógio segue até 20h29, e a tela fecha com o total do relatório.
  await expect(page.locator('.opening-board[data-collapsed]')).toHaveCount(0, { timeout: 12_000 });
  await expect(page.locator('[data-opening-finish]')).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('[data-opening-clock]')).toHaveText('20h29');
  await expect(page.locator('.opening-board[data-collapsed]')).toBeVisible();
  const sold = (await page.locator('[data-opening-sold]').textContent())!.trim();
  await expect(page.locator('[data-opening-caption]')).toContainText(`${sold} de 40.000`);
  await page.locator('[data-opening-finish]').click();
  await expect(page.locator('[data-report-summary] strong').first()).toHaveText(`${sold} / 40.000`);
  await expect(page.locator('[data-verdict-title]')).toHaveText('Caiu');
  await expect(page.locator('[data-gave-way]')).toBeVisible();
});

test('sem troca única, o relatório diz isso e mostra o par, sem mover o que vem depois', async ({ page }) => {
  // Uma máquina só, sem nada às 15h e com a reserva sem prazo: nenhuma troca sozinha tira esta noite da queda.
  const stuck: Choices = {
    machine: [],
    database: [],
    payment: ['breaker'],
    charge: [],
    network: ['refuse'],
    door: ['open'],
  };
  await openAt(page, 'report', stuck);
  await expect(page.locator('[data-what-if-title]')).toHaveText('O que teria mudado a noite');
  const pair = page.locator('[data-what-if-list] li');
  await expect(pair).toHaveCount(1);
  await expect(pair).toContainText('Nenhuma troca sozinha mudaria o desfecho');
  await expect(pair).toContainText(/às (14h|15h|16h30).*, e (com|sem) .* teria (degradado|aguentado)/);
  const box = await pair.evaluate((li) => {
    const content = [...li.children].reduce((sum, el) => Math.max(sum, el.getBoundingClientRect().bottom), 0);
    return { bottom: li.getBoundingClientRect().bottom, content };
  });
  expect(box.content, 'a frase cabe no lugar reservado').toBeLessThanOrEqual(box.bottom);
  await expect(pair.getByRole('button')).toHaveText(/Voltar às/);
});

test('link #n=…: ida e volta, outra pessoa vê convite para jogar, link inválido começa do início', async ({
  page,
  context,
}) => {
  await openAt(page, 'report', HELD);
  const expectedHash = `#n=${encode(HELD)}`;
  await page.locator('[data-copy-link]').click();
  await expect(page.locator('[data-copy-link]')).toHaveText('Link copiado');

  // Outra pessoa (nova aba/contexto sem sessionStorage) abre o link compartilhado.
  const friend = await context.newPage();
  await friend.goto(`/sala-de-guerra/${expectedHash}`);
  await expect(friend.locator('[data-stop="report"]')).toBeVisible();
  await expect(friend.locator('[data-verdict-title]')).toHaveText('Aguentou');
  await expect(friend.locator('[data-report-shared]')).toBeVisible();
  await expect(friend.locator('[data-play-own]')).toBeVisible();

  // Clicar no convite leva ao início e limpa o hash.
  await friend.locator('[data-play-own]').click();
  await expect(friend.locator('[data-stop="entrance"]')).toBeVisible();
  expect(friend.url()).not.toContain('#n=');

  // Link inválido começa do início sem erro.
  await friend.goto('/sala-de-guerra/#n=invalido999');
  await expect(friend.locator('[data-stop="entrance"]')).toBeVisible();
  await friend.close();
});

test('voltar a uma sala a partir do relatório funciona para 14h e 19h58', async ({ page }) => {
  await openAt(page, 'report', HELD);
  await page.locator('[data-rewind="door"]').click();
  await expect(page.locator('[data-stop="door"]')).toBeVisible();

  await page.evaluate((value) => sessionStorage.setItem('noite', value), `report result ${encode(HELD)}`);
  await page.reload();
  await page.locator('[data-rewind="machine"]').click();
  await expect(page.locator('[data-stop="room"]')).toBeVisible();
});

test('teclado completo nas 19h58 e no relatório', async ({ page }) => {
  await openAt(page, 'door', BEFORE_DOOR_MANY);
  const waiting = page.locator('[data-door-piece="waiting"]');
  await waiting.focus();
  await page.keyboard.press('Enter');
  await expect(waiting).toHaveAttribute('aria-pressed', 'true');

  const openBtn = page.locator('[data-door-open]');
  await openBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await expect(page.locator('#abertura-titulo')).toBeFocused();

  const skipBtn = page.locator('[data-opening-skip]');
  await skipBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  await expect(page.locator('#relatorio-titulo')).toBeFocused();
});

test('movimento reduzido: 20h mostra linha do tempo parada com a mesma informação', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, 'opening', HELD);
  const opening = page.locator('[data-stop="opening"]');
  await expect(opening.locator('[data-opening-still]')).toBeVisible();
  const items = opening.locator('[data-still-list] li');
  expect(await items.count()).toBeGreaterThanOrEqual(5);
  await expect(opening.locator('[data-still-list]')).toContainText('Provedor lento');
  await expect(opening.locator('[data-still-list]')).toContainText('Cache expirou');
  await expect(opening.locator('[data-still-list]')).toContainText('Rede entre regiões');
  await expect(opening.locator('[data-opening-finish]')).toBeVisible();
});

test('inglês: 19h58, 20h e relatório completos em /en/war-room/', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, 'door', BEFORE_DOOR_MANY, '/en/war-room/');
  await expect(page.locator('[data-stop="door"]')).toContainText('7:58 pm');
  await expect(page.locator('[data-stop="door"]')).toContainText('Three times more people');
  await page.locator('[data-door-piece="waiting"]').click();
  await page.locator('[data-door-open]').click();

  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await expect(page.locator('[data-opening-still]')).toContainText('Provider slowed');
  await page.locator('[data-opening-finish]').click();

  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  await expect(page.locator('[data-verdict-title]')).toHaveText('It held');
  await expect(page.locator('[data-related-cases] a[href="/en/cases/saga/"]')).toBeVisible();
  await expect(page.locator('[data-related-cases] a[href="/en/cases/webhook/"]')).toBeVisible();
  await expect(page.locator('[data-related-cases] a[href="/en/cases/locks/"]')).toBeVisible();
});

test('axe sem violações em 19h58, 20h e relatório', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, 'door', BEFORE_DOOR_MANY);
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-door-piece="waiting"]').click();
  await page.locator('[data-door-open]').click();
  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-opening-finish]').click();
  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

for (const [width, height] of [
  [320, 640],
  [390, 844],
  [768, 1024],
  [1440, 900],
  [1920, 1080],
] as const) {
  test(`sem rolagem horizontal em ${width}x${height} (19h58, 20h e relatório)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await openAt(page, 'door', BEFORE_DOOR_MANY);
    expect(await noOverflow(page), 'door').toBe(true);

    await page.locator('[data-door-piece="waiting"]').click();
    await page.locator('[data-door-open]').click();
    await expect(page.locator('[data-stop="opening"]')).toBeVisible();
    expect(await noOverflow(page), 'opening').toBe(true);

    await page.locator('[data-opening-finish]').click();
    await expect(page.locator('[data-stop="report"]')).toBeVisible();
    expect(await noOverflow(page), 'report').toBe(true);
  });
}

test('peso: entrada continua abaixo de 30 KB comprimidos e encerramento carrega sob demanda', async ({
  page,
}) => {
  await page.goto('/sala-de-guerra/', { waitUntil: 'networkidle' });
  const entranceBytes = await scriptWeight(page);
  expect(entranceBytes).toBeLessThan(30 * 1024);

  // Abrir relatório via #n=… carrega o módulo de encerramento sob demanda.
  await page.goto(`/sala-de-guerra/#n=${encode(HELD)}`, { waitUntil: 'networkidle' });
  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  const reportBytes = await scriptWeight(page);
  expect(reportBytes).toBeGreaterThan(entranceBytes);
});

/** Joga uma sala inteira clicando nas peças, encaixando, ligando portas (se houver), testando e seguindo. */
async function playRoom(
  page: Page,
  moves: { piece: string; slot: string; wires?: [string, string][] }[],
): Promise<void> {
  await page.locator('[data-build]:visible').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  for (const move of moves) {
    await page.locator(`[data-piece="${move.piece}"]`).click();
    await page.locator(`.opening[data-slot="${move.slot}"]`).click();
    for (const [from, to] of move.wires ?? []) {
      await page.locator(`.opening[data-port="${from}"]`).click();
      await page.locator(`.opening[data-port="${to}"]`).click();
    }
  }
  await page.locator('[data-test]:visible').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await page.locator('[data-next]:visible').click();
}

test('ponta a ponta sem atalho: das 14h ao relatório (caminho que aguenta), recarrega no meio, volta/refaz e abre link copiado', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  await page.locator('[data-enter="silent"]').click();
  await expect(page.locator('.room h1')).toContainText('14h');

  // 14h: réplicas
  await playRoom(page, [{ piece: 'replicas', slot: 'app' }]);
  await expect(page.locator('.room h1')).toContainText('15h');

  // 15h: cache
  await playRoom(page, [{ piece: 'cache', slot: 'read' }]);
  await expect(page.locator('.room h1')).toContainText('16h30');

  // Recarrega no meio da noite (16h30) e confirma que retoma no mesmo lugar.
  await page.reload();
  await expect(page.locator('.room')).toBeVisible();
  await expect(page.locator('.room h1')).toContainText('16h30');

  // 16h30: circuit breaker
  await playRoom(page, [{ piece: 'breaker', slot: 'call' }]);
  await expect(page.locator('.room h1')).toContainText('18h');

  // 18h: chave de compra (com ligação puxada app -> keys)
  await playRoom(page, [{ piece: 'key', slot: 'charge', wires: [['app', 'keys']] }]);
  await expect(page.locator('.room h1')).toContainText('19h');

  // 19h: recusar no lado isolado
  await playRoom(page, [{ piece: 'refuse', slot: 'link' }]);
  await expect(page.locator('[data-stop="door"]')).toBeVisible();

  // 19h58: sala de espera -> 20h -> relatório
  await page.locator('[data-door-piece="waiting"]').click();
  await page.locator('[data-door-open]').click();
  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await page.locator('[data-opening-finish]').click();

  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  await expect(page.locator('[data-verdict-title]')).toHaveText('Aguentou');
  await expect(page.locator('[data-report-map-svg] svg')).toBeVisible();

  // Copia o link e abre em página nova (simulando outra pessoa).
  await page.locator('[data-copy-link]').click();
  await expect(page.locator('[data-copy-link]')).toHaveText('Link copiado');
  const expectedHash = `#n=${encode(HELD)}`;
  const shared = await context.newPage();
  await shared.goto(`/sala-de-guerra/${expectedHash}`);
  await expect(shared.locator('[data-stop="report"]')).toBeVisible();
  await expect(shared.locator('[data-verdict-title]')).toHaveText('Aguentou');
  await expect(shared.locator('[data-report-shared]')).toBeVisible();
  await expect(shared.locator('[data-report-map-svg] svg')).toBeVisible();
  await shared.close();

  // Volta às 19h58 pelo relatório, refaz escolhendo "Abrir para todos" e chega de novo ao relatório.
  await page.locator('[data-rewind="door"]').click();
  await expect(page.locator('[data-stop="door"]')).toBeVisible();
  await page.locator('[data-door-piece="open"]').click();
  await page.locator('[data-door-open]').click();
  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await page.locator('[data-opening-finish]').click();
  await expect(page.locator('[data-stop="report"]')).toBeVisible();
});

test('ponta a ponta sem atalho: das 14h ao relatório (caminho que cai, com ponto marcado no desenho final)', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  await page.locator('[data-enter="silent"]').click();
  await expect(page.locator('.room h1')).toContainText('14h');

  // 14h: máquina maior
  await playRoom(page, [{ piece: 'bigger', slot: 'app' }]);
  // 15h: mais conexões
  await playRoom(page, [{ piece: 'connections', slot: 'door' }]);
  // 16h30: tentar de novo (retry)
  await playRoom(page, [{ piece: 'retry', slot: 'call' }]);
  // 18h: chave de compra (app -> keys)
  await playRoom(page, [{ piece: 'key', slot: 'charge', wires: [['app', 'keys']] }]);
  // 19h: vender dos dois lados
  await playRoom(page, [{ piece: 'both', slot: 'link' }]);
  await expect(page.locator('[data-stop="door"]')).toBeVisible();

  // 19h58: abrir para todos
  await page.locator('[data-door-piece="open"]').click();
  await page.locator('[data-door-open]').click();
  await expect(page.locator('[data-stop="opening"]')).toBeVisible();
  await expect(page.locator('.opening-board[data-collapsed]')).toBeVisible();
  await page.locator('[data-opening-finish]').click();

  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  await expect(page.locator('[data-verdict-title]')).toHaveText('Caiu');
  await expect(page.locator('[data-gave-way]')).toBeVisible();
  await expect(page.locator('[data-report-map-svg] svg')).toContainText('cedeu aqui');
});

test('20h sem erros de página nem console nos três tamanhos e com redimensionamento no meio', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const full: Choices = {
    machine: ['replicas', 'cdn'],
    database: ['cache', 'pooler'],
    payment: ['breaker', 'queue'],
    charge: ['key', 'saga'],
    network: ['quota'],
    door: ['open'],
  };

  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await openAt(page, 'opening', full);
    await page.waitForTimeout(800);
    // Redimensiona no meio da simulação para forçar Stream.follow com trajetos de tamanhos diferentes.
    await page.setViewportSize({ width: width === 390 ? 768 : 390, height: width === 390 ? 1024 : 844 });
    await page.waitForTimeout(600);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(600);

    // No desktop, os nós devem se distribuir além da metade esquerda do palco.
    if (width >= 1024) {
      const boardBox = (await page.locator('.opening-board').boundingBox())!;
      const maxX = await page
        .locator('.opening-board .node .faces')
        .evaluateAll((els) => Math.max(...els.map((el) => el.getBoundingClientRect().right)));
      expect(maxX).toBeGreaterThan(boardBox.x + boardBox.width * 0.65);
    }
  }
});

const FULL_NIGHT: Choices = {
  machine: ['replicas', 'cdn'],
  database: ['cache', 'pooler'],
  payment: ['breaker', 'queue'],
  charge: ['key', 'saga'],
  network: ['quota'],
  door: ['open'],
};

test('20h: a legenda fica até o evento seguinte e no fim resta um botão só', async ({ page }) => {
  test.setTimeout(90_000);
  await openAt(page, 'opening', FULL_NIGHT);
  const caption = page.locator('[data-opening-caption]');
  await expect(caption).not.toBeEmpty({ timeout: 15_000 });
  const seen = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        const box = document.querySelector('[data-opening-caption]')!;
        const finish = document.querySelector<HTMLElement>('[data-opening-finish]')!;
        let blank = 0;
        const timer = setInterval(() => {
          if (!box.textContent) blank += 1;
          if (finish.hidden) return;
          clearInterval(timer);
          done(blank);
        }, 100);
      }),
  );
  expect(seen).toBe(0);
  await expect(page.locator('[data-opening-finish]')).toBeVisible();
  await expect(page.locator('[data-opening-skip]')).toBeHidden();
});

test('o relatório marca a própria etapa na barra', async ({ page }) => {
  await openAt(page, 'report', FULL_NIGHT);
  await expect(page.locator('[data-place="report"]')).toHaveAttribute('aria-current', 'step');
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`o desenho do relatório é legível em ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openAt(page, 'report', FULL_NIGHT);
    const svg = page.locator('[data-report-map-svg] svg');
    await expect(svg).toBeVisible();
    const found = await svg.evaluate((element: SVGSVGElement) => {
      const scale = element.getBoundingClientRect().width / element.viewBox.baseVal.width;
      const texts = [...element.querySelectorAll('text')].map((text) => ({
        label: text.textContent ?? '',
        px: Number(text.getAttribute('font-size')) * scale,
        halo: text.getAttribute('paint-order') === 'stroke',
        box: text.getBoundingClientRect(),
      }));
      const crossed: string[] = [];
      texts.forEach((a, i) =>
        texts.slice(i + 1).forEach((b) => {
          const w = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
          const h = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
          if (w > 1 && h > 1) crossed.push(`${a.label} × ${b.label}`);
        }),
      );
      return { smallest: Math.min(...texts.map((t) => t.px)), halo: texts.every((t) => t.halo), crossed };
    });
    expect(found.smallest).toBeGreaterThanOrEqual(11.5);
    expect(found.halo).toBe(true);
    expect(found.crossed).toEqual([]);
  });
}

const PHONE = { width: 390, height: 844 };

test('celular, 20h: junto do nó fica só o título, sem cobrir outro bloco; a explicação vai na legenda', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.setViewportSize(PHONE);
  for (const [path, choices] of [
    ['/sala-de-guerra/', DEGRADED],
    ['/en/war-room/', HELD],
    ['/sala-de-guerra/', FELL],
  ] as const) {
    await openAt(page, 'opening', choices, path);
    const callout = page.locator('[data-closing-callout]');
    const seen = new Set<string>();
    const problems = new Set<string>();
    const finish = page.locator('[data-opening-finish]');
    while (!(await finish.isVisible())) {
      const now = await page.evaluate(() => {
        const callout = document.querySelector<HTMLElement>('[data-closing-callout]')!;
        if (callout.hidden) return null;
        const head = callout.querySelector('[data-closing-callout-head]')!.textContent!;
        const body = callout.querySelector<HTMLElement>('[data-closing-callout-body]')!;
        const chip = callout.getBoundingClientRect();
        const board = document.querySelector('.opening-board')!.getBoundingClientRect();
        const found: string[] = [];
        if (body.offsetParent !== null) found.push('explicação dentro do desenho');
        if (chip.left < board.left - 1 || chip.right > board.right + 1) found.push('rótulo cortado');
        if (chip.top < board.top - 1 || chip.bottom > board.bottom + 1) found.push('rótulo cortado');
        for (const node of document.querySelectorAll<HTMLElement>('.opening-board .node')) {
          const face = node.querySelector('.faces')!.getBoundingClientRect();
          const covered =
            chip.left < face.right - 1 &&
            chip.right > face.left + 1 &&
            chip.top < face.bottom - 1 &&
            chip.bottom > face.top + 1;
          if (covered) found.push(`cobre ${node.dataset['node']}`);
        }
        const caption = document.querySelector('[data-opening-caption]')!.textContent!;
        return { head, found, told: body.textContent!, caption };
      });
      if (now) {
        seen.add(now.head);
        // A câmera da queda ainda anda quando o rótulo aparece.
        if (!(await finish.isVisible())) for (const item of now.found) problems.add(`${now.head}: ${item}`);
        if (!now.caption.includes(now.told)) problems.add(`${now.head}: legenda sem a explicação`);
      }
      await page.waitForTimeout(700);
      // Na queda, o relógio espera a leitura.
      const goOn = page.getByRole('button', { name: /^(Entendi, continuar|Got it, continue)$/ });
      if (await goOn.isVisible()) await goOn.click();
    }
    await page.waitForTimeout(1500);
    await expect(callout.locator('[data-closing-callout-body]')).toBeHidden();
    const action = (await finish.boundingBox())!;
    expect(action.y + action.height, 'o botão do relatório na primeira tela').toBeLessThanOrEqual(
      PHONE.height,
    );
    expect(seen.size).toBeGreaterThan(0);
    expect([...problems], path).toEqual([]);
  }
});

test('celular, relatório: o nome da etapa não encosta em "Som"', async ({ page }) => {
  await page.setViewportSize(PHONE);
  for (const path of ['/sala-de-guerra/', '/en/war-room/']) {
    await openAt(page, 'report', HELD, path);
    const found = await page.evaluate(() => {
      const nav = document.querySelector('flow-night > header nav')!.getBoundingClientRect();
      const current = document.querySelector('flow-night > header nav li[aria-current]')!;
      const range = document.createRange();
      range.selectNodeContents(current);
      const text = range.getBoundingClientRect();
      const sound = document.querySelector('flow-night [data-sound]')!;
      const icon = sound.querySelector('i')!.getBoundingClientRect();
      const hit = document.elementFromPoint(icon.x + icon.width / 2, icon.y + icon.height / 2);
      return {
        room: sound.getBoundingClientRect().left - Math.max(text.right, nav.right),
        boxShown: icon.width > 0 && sound.contains(hit),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(found.room, path).toBeGreaterThanOrEqual(8);
    expect(found.boxShown, path).toBe(true);
    expect(found.overflow).toBe(0);
  }
});

test('celular, 19h58: as três opções e "Abrir as vendas" cabem em 390x844', async ({ page }) => {
  await page.setViewportSize(PHONE);
  for (const path of ['/sala-de-guerra/', '/en/war-room/'])
    for (const choices of [BEFORE_DOOR_MANY, BEFORE_DOOR_SINGLE]) {
      await openAt(page, 'door', choices, path);
      await expect(page.locator('[data-door-piece]')).toHaveCount(3);
      for (const pick of [false, true]) {
        if (pick) await page.locator('[data-door-piece="open"]').click();
        await settled(page);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        const bottom = await page
          .locator('[data-door-open]')
          .evaluate((element) => element.getBoundingClientRect().bottom);
        expect(bottom, path).toBeLessThanOrEqual(PHONE.height);
      }
    }
});

test('celular: o nome da etapa na barra fica numa linha e não encosta em "Som", em todas as etapas', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const stops = ['machine', 'database', 'payment', 'charge', 'network', 'door', 'report'];
  for (const path of ['/sala-de-guerra/', '/en/war-room/'])
    for (const stop of stops) {
      await page.goto(path);
      // Cada parada se restaura com as escolhas das salas anteriores.
      const before = stops.slice(0, stops.indexOf(stop));
      const code = encode(Object.fromEntries(Object.entries(HELD).filter(([room]) => before.includes(room))));
      await page.evaluate(
        (value) => sessionStorage.setItem('noite', value),
        `${stop} ${stop === 'report' ? 'result' : 'look'} ${code}`,
      );
      await page.reload();
      const current = page.locator('flow-night > header nav li[aria-current] > span');
      await expect(current).toBeVisible();
      await settled(page);
      const found = await current.evaluate((element) => {
        const text = element.getBoundingClientRect();
        const sound = document.querySelector('flow-night [data-sound]')!.getBoundingClientRect();
        const nav = element.closest('nav')!.getBoundingClientRect();
        return {
          lines: Math.round(text.height / parseFloat(getComputedStyle(element).fontSize)),
          room: sound.left - Math.max(text.right, nav.right),
        };
      });
      expect(found.lines, `${path} ${stop}`).toBe(1);
      expect(found.room, `${path} ${stop}`).toBeGreaterThanOrEqual(8);
    }
});

for (const [size, choices] of [
  [{ width: 1440, height: 900 }, DEGRADED],
  [{ width: 768, height: 1024 }, HELD],
] as const) {
  test(`${size.width} px, 20h: a caixa do evento não cobre bloco nem nome`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(size);
    await openAt(page, 'opening', choices, '/sala-de-guerra/');
    const finish = page.locator('[data-opening-finish]');
    const seen = new Set<string>();
    const problems = new Set<string>();
    while (!(await finish.isVisible())) {
      const now = await page.evaluate(() => {
        const callout = document.querySelector<HTMLElement>('[data-closing-callout]')!;
        if (callout.hidden) return null;
        const chip = callout.getBoundingClientRect();
        const board = document.querySelector('.opening-board')!.getBoundingClientRect();
        const covers = (box: DOMRect) =>
          chip.left < box.right - 1 &&
          chip.right > box.left + 1 &&
          chip.top < box.bottom - 1 &&
          chip.bottom > box.top + 1;
        const found: string[] = [];
        if (chip.left < board.left - 1 || chip.right > board.right + 1) found.push('sai do desenho');
        if (chip.top < board.top - 1 || chip.bottom > board.bottom + 1) found.push('sai do desenho');
        for (const node of document.querySelectorAll<HTMLElement>('.opening-board .node')) {
          if (covers(node.querySelector('.faces')!.getBoundingClientRect()))
            found.push(`cobre ${node.dataset['node']}`);
          const name = node.querySelector<HTMLElement>('.tag')!;
          if (name.style.visibility !== 'hidden' && covers(name.getBoundingClientRect()))
            found.push(`cobre o nome de ${node.dataset['node']}`);
        }
        return { head: callout.querySelector('[data-closing-callout-head]')!.textContent!, found };
      });
      if (now && !(await finish.isVisible())) {
        seen.add(now.head);
        for (const item of now.found) problems.add(`${now.head}: ${item}`);
      }
      await page.waitForTimeout(500);
    }
    expect(seen.size).toBeGreaterThan(1);
    expect([...problems]).toEqual([]);
  });
}
