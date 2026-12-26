import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { encode, type Choices, type RoomId } from '../src/experience/rules';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const SAME = /Português/g;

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

/** Espera transições CSS terminarem antes de medir contraste com axe. */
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

const enterRoom = async (page: Page, path = '/sala-de-guerra/') => {
  await page.goto(path);
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  await page.locator('[data-enter="silent"]').click();
  await expect(page.locator('.room')).toBeVisible();
  await expect(page.locator('[data-build]')).toBeVisible();
};

const openBuild = async (page: Page, path = '/sala-de-guerra/') => {
  await enterRoom(page, path);
  await settled(page);
  await page.locator('[data-build]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await settled(page);
};

/** Arrasta uma peça da bandeja até um encaixe pelo ponteiro (Pointer Events). */
const dragPieceToSlot = async (page: Page, piece: Locator, slotSelector: string) => {
  const start = (await piece.locator('.figure').boundingBox())!;
  const sx = start.x + start.width / 2;
  const sy = start.y + start.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  // Passa do limiar de 6 px para abrir os encaixes.
  await page.mouse.move(sx, sy - 16, { steps: 3 });
  const target = page.locator(slotSelector);
  await expect(target).toBeVisible();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
  await expect(target).toHaveAttribute('data-near', '');
  await page.mouse.up();
};

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const boxDistance = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => {
  const dx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
  const dy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
  return Math.hypot(dx, dy);
};

const insideViewport = (
  box: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
) => box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1;

test('cada peça das 14h funciona por arrasto, troca rival, testa e avança para a parada provisória', async ({
  page,
}) => {
  await openBuild(page);
  const bigger = page.locator('[data-piece="bigger"]');
  const replicas = page.locator('[data-piece="replicas"]');
  const cdn = page.locator('[data-piece="cdn"]');

  await dragPieceToSlot(page, bigger, '.opening[data-slot="app"]');
  await expect(bigger).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-money]')).toHaveText('R$ 24 mil');
  await expect(page.locator('[data-hours]')).toHaveText('11 h');

  // Réplicas substituem a máquina maior no mesmo lugar.
  await dragPieceToSlot(page, replicas, '.opening[data-slot="app"]');
  await expect(replicas).toHaveAttribute('aria-pressed', 'true');
  await expect(bigger).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.node[data-node="balancer"] .faces')).toBeVisible();
  await expect(page.locator('.node[data-node="app"] [data-name]')).toHaveText('Aplicação, 10 máquinas');
  await expect(page.locator('[data-money]')).toHaveText('R$ 21 mil');
  await expect(page.locator('[data-hours]')).toHaveText('10 h');

  await dragPieceToSlot(page, cdn, '.opening[data-slot="front"]');
  await expect(cdn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.node[data-node="cdn"] .faces')).toBeVisible();
  await expect(page.locator('[data-money]')).toHaveText('R$ 18 mil');
  await expect(page.locator('[data-hours]')).toHaveText('9 h');

  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'test');
  await expect(page.locator('[data-event]')).toContainText('1.100 pedidos por segundo');
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result', { timeout: 10_000 });
  await expect(page.locator('[data-results]')).toContainText('as outras nove absorveram');
  await expect(page.locator('.notes')).toContainText('Escala horizontal');
  await expect(page.locator('.notes')).toContainText('Cache na borda');

  await page.locator('[data-next]').click();
  await expect(page.locator('[data-stop="room"]')).toBeVisible();
  await expect(page.locator('[data-stop="room"] h1')).toContainText('15h');
  await expect(page.locator('[data-stop="room"] h1')).toContainText('A fila mudou de lugar');
});

test.describe('por toque no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('cada peça das 14h funciona por toque e a bandeja fica ao alcance do polegar', async ({ page }) => {
    await page.goto('/sala-de-guerra/');
    await expect(page.locator('flow-night[data-live]')).toBeVisible();
    await page.locator('[data-enter="silent"]').tap();
    await expect(page.locator('[data-build]')).toBeVisible();
    await page.locator('[data-build]').tap();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');

    const trayBox = (await page.locator('.tray').boundingBox())!;
    expect(trayBox.y).toBeGreaterThanOrEqual(844 * 0.45);
    expect(trayBox.y + trayBox.height).toBeLessThanOrEqual(844);

    await page.locator('[data-piece="bigger"]').tap();
    await page.locator('.opening[data-slot="app"]').tap();
    await expect(page.locator('[data-piece="bigger"]')).toHaveAttribute('aria-pressed', 'true');

    await page.locator('[data-piece="replicas"]').tap();
    await page.locator('.opening[data-slot="app"]').tap();
    await expect(page.locator('[data-piece="replicas"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-piece="bigger"]')).toHaveAttribute('aria-pressed', 'false');

    await page.locator('[data-piece="cdn"]').tap();
    await page.locator('.opening[data-slot="front"]').tap();
    await expect(page.locator('[data-piece="cdn"]')).toHaveAttribute('aria-pressed', 'true');

    // Novo toque na peça já colocada tira do desenho.
    await page.locator('[data-piece="cdn"]').tap();
    await expect(page.locator('[data-piece="cdn"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-money]')).toHaveText('R$ 21 mil');

    await page.locator('[data-test]').tap();
    await page.locator('[data-skip]').tap();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    await expect(page.locator('[data-results]')).toContainText('Passou');
  });
});

test('cada peça das 14h funciona só por teclado, com setas, Enter, Espaço e Escape', async ({ page }) => {
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  const silent = page.locator('[data-enter="silent"]');
  await silent.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sala-titulo')).toBeFocused();

  await page.locator('[data-build]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-piece="bigger"]')).toBeFocused();

  // Máquina maior com Enter -> encaixe único -> Enter.
  await page.keyboard.press('Enter');
  await expect(page.locator('.opening[data-slot="app"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-piece="bigger"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-piece="bigger"]')).toBeFocused();

  // Seta para a direita vai para Dez réplicas; Espaço abre dois lugares; seta muda para app.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-piece="replicas"]')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('.opening[data-slot="front"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.opening[data-slot="app"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-piece="replicas"]')).toHaveAttribute('aria-pressed', 'true');

  // Seta para CDN; Enter abre; Escape cancela e devolve o foco; Enter + Enter encaixa na frente.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-piece="cdn"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.opening[data-slot="front"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.opening')).toHaveCount(0);
  await expect(page.locator('[data-piece="cdn"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-piece="cdn"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-test]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-skip]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('[data-results]')).toBeFocused();
});

test('soltar fora dos encaixes devolve a peça para a bandeja', async ({ page }) => {
  await openBuild(page);
  const cdn = page.locator('[data-piece="cdn"]');
  const start = (await cdn.locator('.figure').boundingBox())!;
  const sx = start.x + start.width / 2;
  const sy = start.y + start.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(40, 120, { steps: 10 });
  await page.mouse.up();

  await expect(cdn).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-hint]')).toContainText('voltou para a bandeja');
  await expect(page.locator('[data-money]')).toHaveText('R$ 30 mil');
  // Volta exatamente ao lugar de onde saiu.
  await expect(cdn).not.toHaveAttribute('data-lifted');
  expect((await cdn.locator('.figure').boundingBox())!).toEqual(start);
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`arrastar leva a própria carta, presa onde foi pega (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await openBuild(page);
    const card = page.locator('[data-piece="replicas"]');
    const start = (await card.boundingBox())!;
    const grab = { x: start.x + 90, y: start.y + 24 };
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    const to = { x: grab.x + 30, y: grab.y - 60 };
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.waitForTimeout(700);
    await expect(page.locator('[data-lifted]')).toHaveCount(1);
    const now = (await card.boundingBox())!;
    const scale = now.width / start.width;
    // O ponto da carta que estava sob o ponteiro continua sob ele.
    expect(Math.abs(now.x + 90 * scale - to.x)).toBeLessThan(2);
    expect(Math.abs(now.y + 24 * scale - to.y)).toBeLessThan(2);
    expect(await noOverflow(page)).toBe(true);
    await page.mouse.up();
    await expect(card).not.toHaveAttribute('data-lifted');
  });
}

test('encaixe que não ajuda explica o motivo e não aplica a peça', async ({ page }) => {
  await openBuild(page);

  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await expect(page.locator('[data-piece="cdn"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-hint]')).toHaveText(
    'Dentro da aplicação, o pedido já chegou. A CDN fica antes, perto do público.',
  );

  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="front"]').click();
  await expect(page.locator('[data-piece="replicas"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-hint]')).toHaveText(
    'Um balanceador com uma máquina atrás só repassa a fila.',
  );
});

test('ligação puxada funciona, recusa ligação que não ajuda e exige terminar antes do teste', async ({
  page,
}) => {
  const saved = `payment build ${encode({ machine: ['replicas'], database: ['cache'] })}`;
  await page.addInitScript((value) => sessionStorage.setItem('noite', value), saved);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room')).toBeVisible();
  await expect(page.locator('[data-hour]').first()).toHaveText('16h30');

  await page.locator('[data-piece="queue"]').click();
  await page.locator('.opening[data-slot="behind"]').click();
  await expect(page.locator('[data-hint]')).toHaveText(
    'Puxe da aplicação até a fila, e do worker até o provedor.',
  );
  await expect(page.locator('.opening.port')).toHaveCount(4);

  const pullWire = async (from: string, to: string) => {
    const a = (await page.locator(`.opening[data-port="${from}"]`).boundingBox())!;
    const b = (await page.locator(`.opening[data-port="${to}"]`).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
    await page.mouse.up();
  };

  // Ligação inútil explica e não fecha as portas.
  await pullWire('app', 'worker');
  await expect(page.locator('[data-hint]')).toHaveText(
    'Sem a fila no meio, a compra espera o worker como esperava o provedor.',
  );
  await expect(page.locator('.opening.port')).toHaveCount(4);

  // Tentar testar no meio repete a instrução.
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-hint]')).toHaveText(
    'Puxe da aplicação até a fila, e do worker até o provedor.',
  );

  // As duas ligações certas fecham a montagem.
  await pullWire('app', 'queue');
  await expect(page.locator('.opening.port')).toHaveCount(4);
  await pullWire('worker', 'payment');
  await expect(page.locator('.opening.port')).toHaveCount(0);
  await expect(page.locator('[data-piece="queue"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-hint]')).toContainText('Fila e worker: no lugar.');
});

test('refazer volta para a montagem mantendo as peças e permite trocar a solução', async ({ page }) => {
  await openBuild(page);
  await page.locator('[data-piece="bigger"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.locator('[data-test]').click();
  await page.locator('[data-skip]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('[data-results]')).toContainText('o site saiu do ar');
  await expect(page.locator('.notes')).toContainText('Escala vertical');

  await page.locator('[data-redo]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-piece="bigger"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-money]')).toHaveText('R$ 24 mil');

  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.locator('[data-test]').click();
  await page.locator('[data-skip]').click();
  await expect(page.locator('[data-results]')).toContainText('as outras nove absorveram');
  await expect(page.locator('.notes')).toContainText('Escala horizontal');
});

test('orçamento desconta, devolve ao tirar e recusa quando o dinheiro não chega', async ({ page }) => {
  await openBuild(page);
  await expect(page.locator('[data-money]')).toHaveText('R$ 30 mil');
  await expect(page.locator('[data-hours]')).toHaveText('12 h');

  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await expect(page.locator('[data-money]')).toHaveText('R$ 21 mil');
  await expect(page.locator('[data-hours]')).toHaveText('10 h');

  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="front"]').click();
  await expect(page.locator('[data-money]')).toHaveText('R$ 18 mil');
  await expect(page.locator('[data-hours]')).toHaveText('9 h');

  await page.locator('[data-piece="cdn"]').click();
  await expect(page.locator('[data-money]')).toHaveText('R$ 21 mil');
  await expect(page.locator('[data-hours]')).toHaveText('10 h');

  // Com R$ 28 mil gastos nas paradas anteriores, sobram R$ 2 mil e a sala de espera (R$ 8 mil) é recusada nas 19h58.
  const spent = encode({
    machine: ['replicas', 'cdn'],
    database: ['cache', 'copy'],
    payment: ['queue'],
    charge: [],
    network: ['refuse'],
  });
  await page.evaluate((value) => sessionStorage.setItem('noite', value), `door build ${spent}`);
  await page.reload();
  await expect(page.locator('[data-stop="door"]')).toBeVisible();
  await expect(page.locator('[data-money]')).toHaveText('R$ 2 mil');
  const waiting = page.locator('[data-door-piece="waiting"]');
  await expect(waiting).toHaveAttribute('aria-disabled', 'true');
  await expect(waiting).toContainText('Não cabe no dinheiro que sobrou.');
  await waiting.click({ force: true });
  await expect(page.locator('[data-door-status]')).toHaveText('Não cabe no dinheiro que sobrou.');
  await expect(page.locator('[data-door-open]')).toBeDisabled();
});

test('recarregar no meio devolve a sala e o passo, e teste interrompido volta pronto', async ({ page }) => {
  await openBuild(page);
  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="front"]').click();
  await expect(page.locator('[data-money]')).toHaveText('R$ 18 mil');

  await page.reload();
  await expect(page.locator('.room')).toBeVisible();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-piece="replicas"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-piece="cdn"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-money]')).toHaveText('R$ 18 mil');

  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'test');
  await page.reload();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('[data-results]')).toContainText('Passou');
});

test('som: nada antes do gesto, liga, para com a aba oculta, volta ao mostrar e desliga', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const log = { created: 0, state: 'none', resumes: 0, suspends: 0 };
    (window as unknown as Record<string, unknown>)['__audioLog'] = log;
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor() {
        super();
        log.created += 1;
        log.state = 'running';
      }
      override resume(): Promise<void> {
        log.resumes += 1;
        log.state = 'running';
        return super.resume();
      }
      override suspend(): Promise<void> {
        log.suspends += 1;
        log.state = 'suspended';
        return super.suspend();
      }
    };
  });

  const audioLog = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __audioLog: { created: number; state: string; resumes: number; suspends: number };
          }
        ).__audioLog,
    );

  // Mesmo com preferência salva de antes, nada toca ao abrir a página sem gesto.
  await page.addInitScript(() => localStorage.setItem('som', 'ligado'));
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  await page.waitForTimeout(200);
  expect((await audioLog()).created).toBe(0);
  await expect(page.locator('[data-sound]')).toHaveAttribute('data-on', 'false');

  // Entrar em silêncio mantém desligado.
  await page.locator('[data-enter="silent"]').click();
  await expect(page.locator('.room')).toBeVisible();
  expect((await audioLog()).created).toBe(0);

  // Ligar pelo botão cria e retoma o contexto.
  await page.locator('[data-sound]').click();
  await expect(page.locator('[data-sound]')).toHaveAttribute('data-on', 'true');
  await expect(page.locator('[data-sound]')).toContainText('Desligar som');
  await expect.poll(async () => (await audioLog()).created).toBe(1);
  await expect.poll(async () => (await audioLog()).state).toBe('running');

  // Aba oculta suspende o som; voltar retoma.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await audioLog()).state, { timeout: 2000 }).toBe('suspended');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await audioLog()).state, { timeout: 2000 }).toBe('running');

  // Desligar pelo botão suspende e salva desligado.
  await page.locator('[data-sound]').click();
  await expect(page.locator('[data-sound]')).toHaveAttribute('data-on', 'false');
  await expect(page.locator('[data-sound]')).toContainText('Ligar som');
  await expect.poll(async () => (await audioLog()).state, { timeout: 2000 }).toBe('suspended');
  expect(await page.evaluate(() => localStorage.getItem('som'))).toBe('desligado');
});

test.describe('movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('entra direto e o teste de carga entrega o estado final na hora', async ({ page }) => {
    await page.goto('/sala-de-guerra/');
    await page.locator('[data-enter="silent"]').click();
    await expect(page.locator('.room')).toBeVisible();
    await page.locator('[data-build]').click();
    await page.locator('[data-piece="replicas"]').click();
    await page.locator('.opening[data-slot="app"]').click();
    await page.locator('[data-test]').click();
    // Sem animação, vai direto para o resultado com a mesma informação.
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    await expect(page.locator('[data-results]')).toContainText('Passou');
    await expect(page.locator('.notes .concept')).toHaveCSS('opacity', '1');
  });
});

test('pausar movimento pula a câmera e o teste, e mostra o nome sem espera', async ({ page }) => {
  await page.goto('/sala-de-guerra/');
  await page.locator('header motion-toggle button').click();
  await expect(page.locator('html')).toHaveAttribute('data-still', '');
  await page.locator('[data-enter="silent"]').click();
  await expect(page.locator('.room')).toBeVisible();
  await page.locator('[data-build]').click();
  await page.locator('[data-piece="bigger"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('.notes .late').first()).toHaveCSS('opacity', '1');
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, heading, title] of [
    ['/sala-de-guerra/', 'Sala de guerra', 'A noite, por escrito'],
    ['/en/war-room/', 'War room', 'The night, in writing'],
  ] as const) {
    test(`mostra a entrada e a versão escrita completa em ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
      await expect(page.locator('.written section')).toHaveCount(6);
      for (const control of await page.locator('[data-js]').all()) await expect(control).toBeHidden();
      expect(await noOverflow(page)).toBe(true);
    });
  }
});

for (const [name, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`axe sem violações em todos os passos da sala (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/sala-de-guerra/');
    await expect(page.locator('flow-night[data-live]')).toBeVisible();
    expect(await violations(page)).toEqual([]);

    await page.locator('[data-enter="silent"]').click();
    await expect(page.locator('.room')).toBeVisible();
    expect(await violations(page)).toEqual([]);

    await page.locator('[data-build]').click();
    await page.locator('[data-piece="replicas"]').click();
    expect(await violations(page)).toEqual([]);
    await page.locator('.opening[data-slot="app"]').click();

    await page.locator('[data-test]').click();
    await page.locator('[data-skip]').click();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    expect(await violations(page)).toEqual([]);

    await page.locator('[data-next]').click();
    await expect(page.locator('[data-stop="room"] h1')).toContainText('15h');
    expect(await violations(page)).toEqual([]);
  });
}

test('sem rolagem horizontal de 320 a 1920 em todos os passos', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await page.goto('/sala-de-guerra/');
    expect(await noOverflow(page), `entrada ${width}`).toBe(true);
    await page.locator('[data-enter="silent"]').click();
    expect(await noOverflow(page), `olhar ${width}`).toBe(true);
    await page.locator('[data-build]').click();
    await page.locator('[data-piece="replicas"]').click();
    await page.locator('.opening[data-slot="app"]').click();
    await page.locator('[data-piece="cdn"]').click();
    await page.locator('.opening[data-slot="front"]').click();
    expect(await noOverflow(page), `montar ${width}`).toBe(true);
    await page.locator('[data-test]').click();
    expect(await noOverflow(page), `resultado ${width}`).toBe(true);
    await page.locator('[data-next]').click();
    expect(await noOverflow(page), `breve ${width}`).toBe(true);
    await page.evaluate(() => sessionStorage.clear());
  }
});

test('em inglês, nenhum passo da noite deixa texto em português', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  const checkEnglish = async (step: string) => {
    const words = await page.evaluate(() => {
      const attributes = [...document.querySelectorAll('[aria-label]')].map(
        (element) => element.getAttribute('aria-label') ?? '',
      );
      return `${document.title}\n${document.body.innerText}\n${attributes.join('\n')}`;
    });
    const left = words
      .replace(SAME, '')
      .match(/[^\n]*(?:[áàâãéêíóôõúç]| (?:não|para|uma|dos|das|pelo|com) )[^\n]*/gi);
    expect(left, step).toBeNull();
  };

  await page.goto('/en/war-room/');
  await checkEnglish('entrance');
  await page.locator('[data-enter="silent"]').click();
  await checkEnglish('look');
  await page.locator('[data-build]').click();
  await checkEnglish('build');
  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await checkEnglish('idle');
  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="front"]').click();
  await checkEnglish('placed');
  await page.locator('[data-test]').click();
  await checkEnglish('result');
  await page.locator('[data-next]').click();
  await checkEnglish('database');
});

test('altura sem saltos em 1440x900 e sem transbordar em 390x844', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);

  // Desktop: a sala inteira cabe em 900 px em todos os passos e combinações.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/sala-de-guerra/');
  expect(await height()).toBe(900);
  await page.locator('[data-enter="silent"]').click();
  expect(await height()).toBe(900);
  await page.locator('[data-build]').click();
  expect(await height()).toBe(900);
  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  expect(await height()).toBe(900);
  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="front"]').click();
  expect(await height()).toBe(900);
  await page.locator('[data-test]').click();
  expect(await height()).toBe(900);
  await page.locator('[data-redo]').click();
  expect(await height()).toBe(900);
  await page.locator('[data-test]').click();
  await page.locator('[data-next]').click();
  expect(await height()).toBe(900);

  // Celular: olhar, montar (0, 1 e 2 peças) e refazer mantêm a tela em 844 px sem saltos.
  await page.evaluate(() => sessionStorage.clear());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sala-de-guerra/');
  expect(await height()).toBe(844);
  await page.locator('[data-enter="silent"]').click();
  expect(await height()).toBe(844);
  await page.locator('[data-build]').click();
  expect(await height()).toBe(844);
  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  expect(await height()).toBe(844);
  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="front"]').click();
  expect(await height()).toBe(844);
  await page.locator('[data-test]').click();
  await page.locator('[data-redo]').click();
  expect(await height()).toBe(844);
});

for (const [homePath, nightPath, leaveName, heading] of [
  ['/#noite', '/sala-de-guerra/', 'Sair', 'Sala de guerra'],
  ['/en/#noite', '/en/war-room/', 'Leave', 'War room'],
] as const) {
  test(`entrada a partir da home e volta (${nightPath})`, async ({ page }) => {
    await page.goto(homePath);
    const door = page.locator('#noite [data-door]');
    await expect(door).toBeVisible();
    await expect(door).toHaveAttribute('href', nightPath);
    await door.click();
    await expect(page).toHaveURL(new RegExp(`${nightPath}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await page.locator('header').getByRole('link', { name: leaveName }).click();
    await expect(page).toHaveURL(new RegExp(`${homePath.replace('#', '#')}$`));
  });
}

test('queda às 14h com réplicas: destaca antes, rótulo perto, dura para ler, outras nove absorvem e sem saltos', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBuild(page);
  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();

  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as Record<string, unknown>)['__eventLog'] = log;
    const node = document.querySelector('[data-event]')!;
    new MutationObserver(() => {
      const text = node.textContent?.trim() ?? '';
      if (text) log.push(text);
    }).observe(node, { childList: true, characterData: true, subtree: true });
  });

  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  expect(await height()).toBe(900);

  await page.locator('[data-test]').click();
  const room = page.locator('.room');

  // 1. Aviso: máquina alvo destacada ANTES de cair, resto e túnel recuados, callout perto.
  await expect(room).toHaveAttribute('data-outage', 'warn', { timeout: 6000 });
  const target = page.locator('.node[data-node="app"] .faces > span[data-target]');
  await expect(target).toHaveCount(1);
  await expect(page.locator('.node[data-node="app"] .faces > span[data-lost]')).toHaveCount(0);
  const callout = page.locator('[data-callout]');
  await expect(callout).toBeVisible();
  await expect(callout).toHaveAttribute('aria-hidden', 'true');
  const targetWarnBox = (await target.boundingBox())!;
  const calloutWarnBox = (await callout.boundingBox())!;
  expect(boxDistance(targetWarnBox, calloutWarnBox)).toBeLessThanOrEqual(80);

  // Espera a transição de recuo de contraste (320ms) assentar um pouco antes de ler opacidade.
  await page.waitForTimeout(380);
  const opacities = await page.evaluate(() => ({
    target: Number(getComputedStyle(document.querySelector('.faces > span[data-target]')!).opacity),
    db: Number(getComputedStyle(document.querySelector('.node[data-node="database"]')!).opacity),
    tunnel: Number(getComputedStyle(document.querySelector('.tunnel')!).opacity),
  }));
  expect(opacities.target).toBeGreaterThan(0.9);
  expect(opacities.db).toBeLessThan(0.6);
  expect(opacities.tunnel).toBeLessThan(0.6);
  expect(await height()).toBe(900);

  // 2 e 3. Consequência: 1 máquina parada, selo "parou" colado, callout com efeito real, sem erro, dura >= 1,6s.
  await expect(room).toHaveAttribute('data-outage', 'lost', { timeout: 4000 });
  await expect(room).toHaveAttribute('data-outage-effect', 'many');
  const lostFace = page.locator('.node[data-node="app"] .faces > span[data-lost]');
  await expect(lostFace).toHaveCount(1);
  await expect(page.locator('.node[data-node="app"]')).not.toHaveAttribute('data-jam', '');
  const lostTag = page.locator('[data-lost-tag]');
  await expect(lostTag).toBeVisible();
  await expect(lostTag).toHaveText('parou');
  await expect(lostTag).toHaveAttribute('aria-hidden', 'true');
  await expect(callout).toContainText('32%');
  await expect(page.locator('[data-reading="errors"] [data-value]')).toHaveText('0%');

  const lostBox = (await lostFace.boundingBox())!;
  const tagBox = (await lostTag.boundingBox())!;
  const calloutLostBox = (await callout.boundingBox())!;
  expect(boxDistance(lostBox, tagBox)).toBeLessThanOrEqual(24);
  expect(boxDistance(lostBox, calloutLostBox)).toBeLessThanOrEqual(80);
  expect(await height()).toBe(900);

  // A explicação espera pela leitura: só o clique passa adiante.
  await expect(page.locator('[data-event]')).toContainText('as outras seguiram atendendo');
  await page.waitForTimeout(4000);
  await expect(room).toHaveAttribute('data-outage', 'lost');
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();

  // 4. Termina no resultado limpo, altura intacta e um anúncio por fase.
  await expect(room).toHaveAttribute('data-step', 'result', { timeout: 5000 });
  await expect(room).not.toHaveAttribute('data-outage');
  expect(await height()).toBe(900);

  const events = await page.evaluate(() => (window as unknown as { __eventLog: string[] }).__eventLog);
  expect(events.length).toBeGreaterThanOrEqual(3);
  expect(events.length).toBeLessThanOrEqual(5);
  for (let i = 1; i < events.length; i += 1) expect(events[i]).not.toBe(events[i - 1]);
});

test('queda às 14h com uma máquina só: tudo para, fila e erros sobem e pular no meio funciona', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBuild(page);
  await page.locator('[data-piece="bigger"]').click();
  await page.locator('.opening[data-slot="app"]').click();

  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  await page.locator('[data-test]').click();
  const room = page.locator('.room');

  await expect(room).toHaveAttribute('data-outage', 'warn', { timeout: 6000 });
  await expect(page.locator('.node[data-node="app"] .faces > span[data-target]')).toHaveCount(1);
  await expect(page.locator('.node[data-node="app"] .faces > span[data-lost]')).toHaveCount(0);

  await expect(room).toHaveAttribute('data-outage', 'lost', { timeout: 4000 });
  await expect(room).toHaveAttribute('data-outage-effect', 'down');
  const lostFace = page.locator('.node[data-node="app"] .faces > span[data-lost]');
  await expect(lostFace).toHaveCount(1);
  await expect(page.locator('.node[data-node="app"]')).toHaveAttribute('data-jam', '');
  await expect(page.locator('[data-reading="errors"]')).toHaveAttribute('data-alert', '');
  await expect(page.locator('[data-reading="errors"] [data-value]')).toHaveText('100%', {
    timeout: 2000,
  });
  await expect(page.locator('.node[data-node="app"] [data-metric]')).toContainText('4.400 na fila', {
    timeout: 2000,
  });

  const lostTag = page.locator('[data-lost-tag]');
  const callout = page.locator('[data-callout]');
  await expect(lostTag).toHaveText('parou');
  await expect(callout).toContainText('Tudo parou');
  await expect(callout).toContainText('100%');
  const lostBox = (await lostFace.boundingBox())!;
  expect(boxDistance(lostBox, (await lostTag.boundingBox())!)).toBeLessThanOrEqual(24);
  expect(boxDistance(lostBox, (await callout.boundingBox())!)).toBeLessThanOrEqual(80);
  expect(await height()).toBe(900);

  // Diz por que parou e espera pela leitura; pausar o movimento não leva embora a explicação.
  await expect(page.locator('[data-event]')).toContainText('não havia outra para atender');
  await page.waitForTimeout(4000);
  await expect(room).toHaveAttribute('data-outage', 'lost');
  await page
    .getByRole('button', { name: /^Pausar/ })
    .first()
    .click();
  await expect(room).toHaveAttribute('data-outage', 'lost');
  await expect(callout).toContainText('Tudo parou');
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(room).toHaveAttribute('data-step', 'result');
  await expect(room).not.toHaveAttribute('data-outage');
  await expect(page.locator('[data-reading="errors"]')).not.toHaveAttribute('data-alert');
  expect(await height()).toBe(900);
});

test('no celular (390x844), a cena inteira da queda cabe sem rolar nos dois casos', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const piece of [null, 'replicas'] as const) {
    await openBuild(page);
    if (piece) {
      await page.locator(`[data-piece="${piece}"]`).click();
      await page.locator('.opening[data-slot="app"]').click();
    }
    await page.locator('[data-test]').click();
    const room = page.locator('.room');
    await expect(room).toHaveAttribute('data-outage', 'lost', { timeout: 6000 });

    const dims = await page.evaluate(() => ({
      scrollH: document.documentElement.scrollHeight,
      scrollW: document.documentElement.scrollWidth,
    }));
    expect(dims.scrollH, `altura ${piece ?? 'uma'}`).toBeLessThanOrEqual(844);
    expect(dims.scrollW, `largura ${piece ?? 'uma'}`).toBeLessThanOrEqual(390);

    const lostFace = page.locator('.node[data-node="app"] .faces > span[data-lost]');
    const lostTag = page.locator('[data-lost-tag]');
    const callout = page.locator('[data-callout]');
    const skip = page.locator('[data-skip]');
    const readings = page.locator('.readings');

    const [faceBox, tagBox, calloutBox, skipBox, readingsBox] = await Promise.all([
      lostFace.boundingBox(),
      lostTag.boundingBox(),
      callout.boundingBox(),
      skip.boundingBox(),
      readings.boundingBox(),
    ]);
    for (const [label, box] of [
      ['face', faceBox],
      ['tag', tagBox],
      ['callout', calloutBox],
      ['skip', skipBox],
      ['readings', readingsBox],
    ] as const) {
      expect(box, `${label} ${piece ?? 'uma'}`).not.toBeNull();
      expect(insideViewport(box!, 390, 844), `${label} dentro da tela (${piece ?? 'uma'})`).toBe(true);
    }
    expect(boxDistance(faceBox!, tagBox!)).toBeLessThanOrEqual(24);
    expect(boxDistance(faceBox!, calloutBox!)).toBeLessThanOrEqual(80);
    await page.evaluate(() => sessionStorage.clear());
  }
});

test.describe('movimento reduzido na queda', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('resultado das 14h mostra qual máquina caiu, com réplicas, uma máquina só e em inglês', async ({
    page,
  }) => {
    await openBuild(page);
    await page.locator('[data-piece="replicas"]').click();
    await page.locator('.opening[data-slot="app"]').click();
    await page.locator('[data-test]').click();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    const lostFace = page.locator('.node[data-node="app"] .faces > span[data-lost]');
    await expect(lostFace).toHaveCount(1);
    const lostTag = page.locator('[data-lost-tag]');
    await expect(lostTag).toBeVisible();
    await expect(lostTag).toHaveText('parou');
    expect(boxDistance((await lostFace.boundingBox())!, (await lostTag.boundingBox())!)).toBeLessThanOrEqual(
      24,
    );

    // Refazer limpa o marcador de queda.
    await page.locator('[data-redo]').click();
    await expect(lostFace).toHaveCount(0);
    await expect(lostTag).toBeHidden();

    // Uma máquina só (máquina maior).
    await page.locator('[data-piece="bigger"]').click();
    await page.locator('.opening[data-slot="app"]').click();
    await page.locator('[data-test]').click();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    await expect(lostFace).toHaveCount(1);
    await expect(lostTag).toBeVisible();
    await expect(lostTag).toHaveText('parou');

    // Em inglês.
    await page.evaluate(() => sessionStorage.clear());
    await openBuild(page, '/en/war-room/');
    await page.locator('[data-piece="replicas"]').click();
    await page.locator('.opening[data-slot="app"]').click();
    await page.locator('[data-test]').click();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    await expect(page.locator('.node[data-node="app"] .faces > span[data-lost]')).toHaveCount(1);
    await expect(page.locator('[data-lost-tag]')).toHaveText('stopped');
  });
});

test('montar e refazer não mentem: peça nova mostra aguardando teste no painel e banco usa limite real', async ({
  page,
}) => {
  await openBuild(page);
  // Antes de mexer, banco mostra uso contra limite do banco (150), nunca o pool de 20.
  await expect(page.locator('.node[data-node="database"] [data-metric]')).toContainText('de 150 conexões');

  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await expect(page.locator('[data-readings-note]')).toBeVisible();
  await expect(page.locator('[data-readings-note]')).toContainText('aguardando teste');
  await expect(page.locator('.node[data-node="app"] [data-metric]')).not.toContainText('aguardando teste');
  await expect(page.locator('.node[data-node="app"] [data-metric]')).not.toContainText('95%');
  await expect(page.locator('.node[data-node="app"] [data-metric]')).not.toContainText('0%');
  await expect(page.locator('[data-reading="mean"] [data-value]')).toHaveText('—');
  await expect(page.locator('[data-reading="p99"] [data-value]')).toHaveText('—');
  await expect(page.locator('[data-reading="errors"] [data-value]')).toHaveText('—');

  // Roda o teste e clica em Refazer: volta a mostrar aguardando teste no painel, nunca 95% antigo.
  await page.locator('[data-test]').click();
  await page.locator('[data-skip]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await page.locator('[data-redo]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-readings-note]')).toContainText('aguardando teste');
  await expect(page.locator('.node[data-node="app"] [data-metric]')).not.toContainText('95%');
});

test('queda da máquina única mostra fora do ar, sem 100% de CPU e sem melhorar média/p99', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBuild(page);
  await page.locator('[data-piece="bigger"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.locator('[data-test]').click();
  const room = page.locator('.room');

  await expect(room).toHaveAttribute('data-outage', 'lost', { timeout: 6000 });
  await expect(page.locator('.node[data-node="app"] [data-metric]')).toContainText('fora do ar');
  await expect(page.locator('.node[data-node="app"] [data-metric]')).not.toContainText('100% do processador');
  await expect(page.locator('[data-reading="mean"] [data-value]')).toHaveText('—');
  await expect(page.locator('[data-reading="p99"] [data-value]')).toHaveText('—');

  await page.locator('[data-skip]').click();
  await expect(room).toHaveAttribute('data-step', 'result');
  // Frase única no veredito quando o teste provoca queda total.
  await expect(page.locator('[data-results] .verdict')).toHaveText(
    'Aguentou a carga, mas quando o teste desligou a máquina, o site saiu do ar.',
  );
  await expect(page.locator('[data-results] .verdict-sub')).toHaveCount(0);
});

test('resultado destaca veredito, mostra uma aba por vez, preserva antes no resize e mantém ações visíveis', async ({
  page,
}) => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(vp);
    await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
    await openBuild(page);
    await page.locator('[data-piece="replicas"]').click();
    await page.locator('.opening[data-slot="app"]').click();
    await page.locator('[data-piece="cdn"]').click();
    await page.locator('.opening[data-slot="front"]').click();
    await page.locator('[data-test]').click();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    await settled(page);

    const nextBox = (await page.locator('[data-next]').boundingBox())!;
    const redoBox = (await page.locator('[data-redo]').boundingBox())!;
    expect(insideViewport(nextBox, vp.width, vp.height), `Seguir visível em ${vp.width}x${vp.height}`).toBe(
      true,
    );
    expect(insideViewport(redoBox, vp.width, vp.height), `Refazer visível em ${vp.width}x${vp.height}`).toBe(
      true,
    );

    // Preserva "antes, ..." após redimensionar.
    await expect(page.locator('[data-reading="p99"] [data-was]')).toContainText('antes,');
    await page.setViewportSize({ width: vp.width - 20, height: vp.height });
    await page.waitForTimeout(100);
    await expect(page.locator('[data-reading="p99"] [data-was]')).toContainText('antes,');

    // Melhoria e custo aparecem juntos sem clique; só "Onde seria a melhor escolha" fica atrás de clique.
    const firstNote = page.locator('.note').first();
    await expect(firstNote.locator('[data-gain]')).toBeVisible();
    await expect(firstNote.locator('[data-cost]')).toBeVisible();
    await expect(firstNote.locator('[data-best]')).toBeHidden();
    const more = firstNote.locator('[data-more]');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(firstNote.locator('[data-best]')).toBeVisible();

    await page.evaluate(() => sessionStorage.clear());
  }
});

test('encaixes têm rótulo curto visível e a CDN nasce onde foi solta', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBuild(page);
  await page.locator('[data-piece="cdn"]').click();
  const front = page.locator('.opening[data-slot="front"]');
  await expect(front.locator('.slot-label')).toBeVisible();
  await expect(front.locator('.slot-label')).toHaveText('Na entrada');
  const slotBox = (await front.boundingBox())!;
  const slotCenter = { x: slotBox.x + slotBox.width / 2, y: slotBox.y + slotBox.height / 2 };

  await front.click();
  await page.waitForTimeout(250);
  const cdnBox = (await page.locator('.node[data-node="cdn"] .faces').boundingBox())!;
  const cdnCenter = { x: cdnBox.x + cdnBox.width / 2, y: cdnBox.y + cdnBox.height / 2 };
  expect(Math.hypot(slotCenter.x - cdnCenter.x, slotCenter.y - cdnCenter.y)).toBeLessThanOrEqual(24);
});

test('carregamento sob demanda, sem vazamento de ouvintes e contratos de parada/min', async ({ page }) => {
  const loaded: string[] = [];
  page.on('response', (res) => {
    const url = res.url();
    if (url.endsWith('.js')) loaded.push(url);
  });
  await page.addInitScript(() => {
    const counts = { win: 0, doc: 0 };
    (window as unknown as { __listeners: typeof counts }).__listeners = counts;
    const origWinAdd = window.addEventListener.bind(window);
    const origWinRem = window.removeEventListener.bind(window);
    window.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
      counts.win += 1;
      if (opts && typeof opts === 'object' && 'signal' in opts && opts.signal instanceof AbortSignal) {
        opts.signal.addEventListener('abort', () => (counts.win -= 1), { once: true });
      }
      return origWinAdd(type, fn, opts as AddEventListenerOptions);
    }) as typeof window.addEventListener;
    window.removeEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
      counts.win -= 1;
      return origWinRem(type, fn, opts as EventListenerOptions);
    }) as typeof window.removeEventListener;
    const origDocAdd = document.addEventListener.bind(document);
    document.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
      counts.doc += 1;
      if (opts && typeof opts === 'object' && 'signal' in opts && opts.signal instanceof AbortSignal) {
        opts.signal.addEventListener('abort', () => (counts.doc -= 1), { once: true });
      }
      return origDocAdd(type, fn, opts as AddEventListenerOptions);
    }) as typeof document.addEventListener;
  });

  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  expect(loaded.some((u) => u.includes('/room.'))).toBe(false);
  expect(loaded.some((u) => u.includes('/sound.'))).toBe(false);

  await page.locator('[data-enter="silent"]').click();
  await expect(page.locator('.room')).toBeVisible();
  expect(loaded.some((u) => u.includes('/room.'))).toBe(true);

  await page.locator('motion-toggle button').click();
  await page.locator('[data-build]').click();
  await page.locator('[data-test]').click();
  const baseCounts = await page.evaluate(() => ({
    ...(window as unknown as { __listeners: { win: number; doc: number } }).__listeners,
  }));
  for (let i = 0; i < 4; i += 1) {
    await page.locator('[data-redo]').click();
    await page.locator('[data-test]').click();
  }
  const afterCounts = await page.evaluate(() => ({
    ...(window as unknown as { __listeners: { win: number; doc: number } }).__listeners,
  }));
  expect(afterCounts.win - baseCounts.win).toBeLessThanOrEqual(2);
  expect(afterCounts.doc - baseCounts.doc).toBeLessThanOrEqual(2);

  // Contrato: report restaurado carrega o encerramento sob demanda e mostra o relatório real.
  const fullCode = encode({
    machine: ['replicas'],
    database: ['cache'],
    payment: ['breaker'],
    charge: ['key'],
    network: ['refuse'],
    door: ['waiting'],
  });
  await page.evaluate((code) => sessionStorage.setItem('noite', `report result ${code}`), fullCode);
  await page.reload();
  await expect(page.locator('[data-stop="report"]')).toBeVisible();
  await expect(page.locator('[data-verdict-title]')).toHaveText('Aguentou');

  // Contrato: min: 1 em network impede rodar teste sem escolher peça.
  const beforeNet = encode({
    machine: ['replicas'],
    database: ['cache'],
    payment: ['breaker'],
    charge: ['key'],
  });
  await page.evaluate((code) => sessionStorage.setItem('noite', `network build ${code}`), beforeNet);
  await page.reload();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-live-region]')).toContainText('Escolha uma opção antes de seguir.');
});

test('som bloqueado não gera erro nem mente o estado, e Tab não liga o som', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    localStorage.setItem('som', 'ligado');
    (window as unknown as { AudioContext: unknown }).AudioContext = class BlockedAudioContext {
      state = 'suspended';
      resume() {
        return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
      }
      close() {
        return Promise.resolve();
      }
    };
  });
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  await expect(page.locator('[data-sound]')).toHaveAttribute('data-on', 'false');

  await page.locator('[data-enter="sound"]').click();
  await expect(page.locator('.room')).toBeVisible();
  await expect(page.locator('[data-sound]')).toHaveAttribute('data-on', 'false');
  expect(errors).toEqual([]);
});

test('acessibilidade: ligações por teclado anunciam no live region, foco sobrevive ao resize, pointercancel não trava Enter e zoom 200% não sobrepõe', async ({
  page,
}) => {
  // 1. Foco preservado ao redimensionar com encaixe aberto + pointercancel não engole próximo Enter.
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBuild(page);
  const cdn = page.locator('[data-piece="cdn"]');
  await cdn.click();
  await expect(page.locator('.opening[data-slot="front"]')).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.waitForTimeout(100);
  await expect(page.locator('.opening[data-slot="front"]')).toBeFocused();
  await page.keyboard.press('Escape');

  // Simula pointerdown + pointermove (>6px) + pointercancel e depois Enter.
  const box = (await cdn.boundingBox())!;
  await cdn.dispatchEvent('pointerdown', {
    pointerId: 1,
    button: 0,
    clientX: box.x + 10,
    clientY: box.y + 10,
  });
  await page.evaluate(
    ({ x, y }) => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: x, clientY: y - 20 }));
      window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, clientX: x, clientY: y - 20 }));
    },
    { x: box.x + 10, y: box.y + 10 },
  );
  await cdn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.opening[data-slot="front"]')).toBeVisible();
  await page.keyboard.press('Escape');

  // 2. Zoom 200% (720x450): sem overflow horizontal e sem sobreposição app x payment.
  await page.setViewportSize({ width: 720, height: 450 });
  await page.locator('[data-piece="replicas"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await page.waitForTimeout(200);
  expect(await noOverflow(page)).toBe(true);
  const appTag = (await page.locator('.node[data-node="app"] .tag').boundingBox())!;
  const payTag = (await page.locator('.node[data-node="payment"] .tag').boundingBox())!;
  const overlapX = Math.max(
    0,
    Math.min(appTag.x + appTag.width, payTag.x + payTag.width) - Math.max(appTag.x, payTag.x),
  );
  const overlapY = Math.max(
    0,
    Math.min(appTag.y + appTag.height, payTag.y + payTag.height) - Math.max(appTag.y, payTag.y),
  );
  expect(overlapX * overlapY).toBe(0);

  // 3. Ligações nas 16h30 só por teclado anunciam cada etapa no live region persistente.
  const beforePay = encode({ machine: ['replicas'], database: ['cache'] });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate((code) => sessionStorage.setItem('noite', `payment build ${code}`), beforePay);
  await page.reload();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await page.locator('[data-piece="queue"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('.opening[data-slot="behind"]').focus();
  await page.keyboard.press('Enter');
  const live = page.locator('[data-live-region]');
  await page.locator('.opening[data-port="app"]').focus();
  await page.keyboard.press('Enter');
  await expect(live).toContainText('selecionado');
  await page.locator('.opening[data-port="queue"]').focus();
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Falta 1 ligação');
  // Repetir a mesma ligação avisa que já está feita.
  await page.locator('.opening[data-port="app"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('.opening[data-port="queue"]').focus();
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Essa ligação já está feita');
  // Completa a segunda ligação.
  await page.locator('.opening[data-port="worker"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('.opening[data-port="payment"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-piece="queue"]')).toHaveAttribute('aria-pressed', 'true');
});

test('15h: herda 10 réplicas pedindo 200 conexões, arrasta cache e mostra evento de expiração destacado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const after14 = encode({ machine: ['replicas'] });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `database look ${code}`);
  }, after14);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('15h');
  await expect(page.locator('[data-origin]')).toContainText('200 conexões');
  await expect(page.locator('.node[data-node="database"] [data-metric]')).toContainText('200 pedidas');
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-build]').click();
  await settled(page);
  // Todas as 4 peças cabem na bandeja em 1440x900 sem transbordar.
  const pieces = page.locator('.tray [data-piece]');
  await expect(pieces).toHaveCount(4);
  for (let i = 0; i < 4; i += 1) {
    const box = (await pieces.nth(i).boundingBox())!;
    expect(insideViewport(box, 1440, 900)).toBe(true);
  }

  // Arrasta cache e pooler.
  await dragPieceToSlot(page, page.locator('[data-piece="cache"]'), '.opening[data-slot="read"]');
  await expect(page.locator('.node[data-node="cache"] .faces')).toBeVisible();
  await dragPieceToSlot(page, page.locator('[data-piece="pooler"]'), '.opening[data-slot="door"]');
  await expect(page.locator('.node[data-node="pooler"] .faces')).toBeVisible();

  // Recarregar mantém a sala das 15h e as peças.
  await page.reload();
  await expect(page.locator('.room h1')).toContainText('15h');
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-piece="cache"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-piece="pooler"]')).toHaveAttribute('aria-pressed', 'true');

  // Roda o teste e verifica o evento de expiração simultânea do cache.
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-spotlight', 'expired', { timeout: 6000 });
  await expect(page.locator('[data-lost-tag]')).toBeVisible();
  await expect(page.locator('[data-lost-tag]')).toHaveText('expirou');
  await expect(page.locator('[data-callout]')).toBeVisible();
  await expect(page.locator('[data-callout-head]')).toContainText('Cache expirou');
  await expect(page.locator('.node[data-node="crowd"]')).toHaveAttribute('data-dim', '');

  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result', { timeout: 10_000 });
  await expect(page.locator('.note').first().locator('[data-gain]')).toBeVisible();
  await expect(page.locator('.note').first().locator('[data-cost]')).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
});

test('15h: réplica de leitura por teclado, 4 peças cabem em 390x844, movimento reduzido e inglês', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  const after14 = encode({ machine: ['bigger'] });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `database build ${code}`);
  }, after14);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('15h');
  await settled(page);

  const pieces = page.locator('.tray [data-piece]');
  await expect(pieces).toHaveCount(4);
  expect(await noOverflow(page)).toBe(true);
  for (let i = 0; i < 4; i += 1) {
    const box = (await pieces.nth(i).boundingBox())!;
    expect(box.width).toBeGreaterThan(100);
    expect(box.x + box.width).toBeLessThanOrEqual(391);
  }
  expect(await violations(page)).toEqual([]);

  // Escolhe réplica de leitura pelo teclado (setas até o encaixe ao lado do banco).
  await page.locator('[data-piece="copy"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.opening[data-slot="read"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.opening[data-slot="side"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.node[data-node="copy"] .faces')).toBeVisible();
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('.node[data-node="copy"] [data-metric]')).toContainText('leituras do mapa');

  // Em inglês, sem texto em português.
  await page.evaluate(
    (code) => sessionStorage.setItem('noite', `database look ${code}`),
    encode({ machine: ['replicas'] }),
  );
  await page.goto('/en/war-room/');
  await expect(page.locator('.room h1')).toContainText('3 pm');
  await expect(page.locator('[data-origin]')).toContainText('200 connections');
  const enText = await page.locator('.room').innerText();
  expect(enText).not.toMatch(/conexões|leituras|aguardando|expirou|Das 14h/i);
});

test('16h30: ligação puxada por arrasto na fila, evento de breaker aberto e retry destacado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const after15 = encode({ machine: ['replicas'], database: ['cache', 'pooler'] });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `payment look ${code}`);
  }, after15);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('16h30');
  await expect(page.locator('[data-origin]')).toContainText('Das 14h–15h:');
  await expect(page.locator('.node[data-node="payment"] [data-metric]')).toContainText('8 s');
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-build]').click();
  await settled(page);

  // Arrasta fila para o encaixe behind e puxa as duas ligações de um ponto a outro com o ponteiro.
  await dragPieceToSlot(page, page.locator('[data-piece="queue"]'), '.opening[data-slot="behind"]');
  await expect(page.locator('.opening.port')).toHaveCount(4);

  const pullWire = async (from: string, to: string) => {
    const a = (await page.locator(`.opening[data-port="${from}"]`).boundingBox())!;
    const b = (await page.locator(`.opening[data-port="${to}"]`).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
    await page.mouse.up();
  };
  await pullWire('app', 'queue');
  await pullWire('worker', 'payment');
  await expect(page.locator('[data-piece="queue"]')).toHaveAttribute('aria-pressed', 'true');

  // Coloca também o circuit breaker.
  await dragPieceToSlot(page, page.locator('[data-piece="breaker"]'), '.opening[data-slot="call"]');
  await expect(page.locator('[data-piece="breaker"]')).toHaveAttribute('aria-pressed', 'true');

  // Recarregar mantém 16h30 e as peças.
  await page.reload();
  await expect(page.locator('.room h1')).toContainText('16h30');
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
  await expect(page.locator('[data-piece="queue"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-piece="breaker"]')).toHaveAttribute('aria-pressed', 'true');

  // Roda o teste e vê os eventos destacados da fila e do circuit breaker.
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-spotlight', 'pay-queue', { timeout: 5000 });
  await expect(page.locator('[data-callout-head]')).toContainText('Fila absorve');
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('.room')).toHaveAttribute('data-spotlight', 'pay-breaker', { timeout: 5000 });
  await expect(page.locator('[data-lost-tag]')).toHaveText('aberto');
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result', { timeout: 8000 });
  expect(await noOverflow(page)).toBe(true);
});

test('16h30: retry em 390x844, evento de tempestade e inglês sem português', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const after15 = encode({ machine: ['bigger'], database: ['cache'] });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `payment build ${code}`);
  }, after15);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('16h30');
  expect(await noOverflow(page)).toBe(true);
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-piece="retry"]').click();
  await page.locator('.opening[data-slot="call"]').click();
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-spotlight', 'pay-storm', { timeout: 5000 });
  await expect(page.locator('[data-lost-tag]')).toContainText('27×');
  await page.locator('[data-skip]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');

  await page.evaluate((code) => sessionStorage.setItem('noite', `payment look ${code}`), after15);
  await page.goto('/en/war-room/');
  await expect(page.locator('.room h1')).toContainText('4:30 pm');
  await expect(page.locator('[data-origin]')).toContainText('From 2–3 pm:');
  const enText = await page.locator('.room').innerText();
  expect(enText).not.toMatch(/Das 14h|lento|acumulando|aberto|conexões/i);
});

test('18h: duas pessoas do chamado no desenho, contador ledger, ligação de chave e saga, evento destacado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const after1630 = encode({ machine: ['replicas'], database: ['cache'], payment: ['queue'] });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `charge look ${code}`);
  }, after1630);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('18h');
  await expect(page.locator('[data-origin]')).toContainText('Das 16h30:');
  // Duas pessoas do chamado visíveis no desenho e contador ledger preenchido.
  await expect(page.locator('[data-tickets]')).toBeVisible();
  await expect(page.locator('[data-ticket-twice]')).toContainText('Cobrada 2×');
  await expect(page.locator('[data-ticket-late]')).toContainText('reserva venceu');
  await expect(page.locator('[data-ledger]')).toBeVisible();
  await expect(page.locator('[data-ledger-item="a"] [data-label]')).toHaveText('Cobrados duas vezes');
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-build]').click();
  await settled(page);

  // Coloca chave de idempotência (liga worker -> keys) e saga (liga database -> saga -> payment).
  await dragPieceToSlot(page, page.locator('[data-piece="key"]'), '.opening[data-slot="charge"]');
  await page.locator('.opening[data-port="worker"]').click();
  await page.locator('.opening[data-port="keys"]').click();
  await expect(page.locator('[data-piece="key"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-ticket-twice]')).toContainText('barrada');

  await dragPieceToSlot(page, page.locator('[data-piece="saga"]'), '.opening[data-slot="undo"]');
  await page.locator('.opening[data-port="database"]').click();
  await page.locator('.opening[data-port="saga"]').click();
  await page.locator('.opening[data-port="saga"]').click();
  await page.locator('.opening[data-port="payment"]').click();
  await expect(page.locator('[data-piece="saga"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-ticket-late]')).toContainText('Estornada');

  // Recarregar mantém 18h e as duas peças.
  await page.reload();
  await expect(page.locator('.room h1')).toContainText('18h');
  await expect(page.locator('[data-piece="key"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-piece="saga"]')).toHaveAttribute('aria-pressed', 'true');

  // Testa e verifica evento destacado e contador ledger atualizado (0 cobrados 2x, estornados).
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-spotlight', 'charge-audit', { timeout: 5000 });
  await expect(page.locator('[data-callout]')).toBeVisible();
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result', { timeout: 8000 });
  await expect(page.locator('[data-ledger-item="a"] [data-value]')).toHaveText('0');
  await expect(page.locator('[data-ledger-item="b"] [data-label]')).toHaveText('Estornados sozinhos');
  expect(await noOverflow(page)).toBe(true);
});

test('18h: reserva sem prazo em 390x844, assentos presos e inglês sem português', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  const after1630 = encode({ machine: ['bigger'], database: ['cache'], payment: ['breaker'] });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `charge build ${code}`);
  }, after1630);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('18h');
  expect(await noOverflow(page)).toBe(true);
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-piece="forever"]').click();
  await page.locator('.opening[data-slot="seat"]').click();
  await expect(page.locator('[data-ticket-late]')).toContainText('Assento preso');
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('[data-ledger-item="c"] [data-label]')).toHaveText('Assentos presos');
  await expect(page.locator('[data-ledger-item="c"] [data-value]')).not.toHaveText('0');

  await page.evaluate((code) => sessionStorage.setItem('noite', `charge look ${code}`), after1630);
  await page.goto('/en/war-room/');
  await expect(page.locator('.room h1')).toContainText('6 pm');
  await expect(page.locator('[data-origin]')).toContainText('From 4:30 pm:');
  await expect(page.locator('[data-ticket-twice]')).toContainText('Charged 2×');
  const enText = await page.locator('.room').innerText();
  expect(enText).not.toMatch(/Das 16h30|Cobrada|reserva venceu|Estornados/i);
});

test('19h: rede partida à vista, recusar/dois lados/cota distinguíveis e parada provisória às 19h58', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const after18 = encode({
    machine: ['replicas'],
    database: ['cache'],
    payment: ['breaker'],
    charge: ['key', 'saga'],
  });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `network look ${code}`);
  }, after18);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('19h');
  await expect(page.locator('[data-origin]')).toContainText('estorno automático');
  await expect(page.locator('.node[data-node="far-app"] .faces')).toBeVisible();
  await expect(page.locator('[data-ledger]')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-build]').click();
  await settled(page);

  // Recusar: sem far-seats, far-app marcado como refuse.
  await dragPieceToSlot(page, page.locator('[data-piece="refuse"]'), '.opening[data-slot="link"]');
  await expect(page.locator('.node[data-node="far-app"]')).toHaveAttribute('data-net', 'refuse');
  await expect(page.locator('.node[data-node="far-seats"]')).toHaveCount(0);

  // Vender dos dois lados: far-seats com data-net="both".
  await dragPieceToSlot(page, page.locator('[data-piece="both"]'), '.opening[data-slot="link"]');
  await expect(page.locator('.node[data-node="far-seats"]')).toHaveAttribute('data-net', 'both');
  await expect(page.locator('.node[data-node="far-seats"] [data-metric]')).toContainText('2 donos');

  // Cota: far-seats com data-net="quota".
  await dragPieceToSlot(page, page.locator('[data-piece="quota"]'), '.opening[data-slot="link"]');
  await expect(page.locator('.node[data-node="far-seats"]')).toHaveAttribute('data-net', 'quota');
  await expect(page.locator('.node[data-node="far-seats"] [data-metric]')).toContainText('40%');

  // Recarregar mantém 19h e a escolha.
  await page.reload();
  await expect(page.locator('.room h1')).toContainText('19h');
  await expect(page.locator('[data-piece="quota"]')).toHaveAttribute('aria-pressed', 'true');

  // Teste destaca o evento da partição e depois avança para a parada provisória das 19h58.
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-spotlight', 'net-quota', { timeout: 5000 });
  await expect(page.locator('[data-lost-tag]')).toHaveText('cota 60/40');
  await page.getByRole('button', { name: 'Entendi, continuar' }).click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result', { timeout: 8000 });
  expect(await noOverflow(page)).toBe(true);

  await page.locator('[data-next]').click();
  await expect(page.locator('[data-stop="door"]')).toBeVisible();
  await expect(page.locator('[data-stop="door"] h1')).toContainText('19h58');
});

test('19h: teclado em 390x844, movimento reduzido e inglês sem português', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  const after18 = encode({
    machine: ['replicas'],
    database: ['cache'],
    payment: ['queue'],
    charge: ['key'],
  });
  await page.addInitScript((code) => {
    if (!sessionStorage.getItem('noite')) sessionStorage.setItem('noite', `network build ${code}`);
  }, after18);
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('.room h1')).toContainText('19h');
  expect(await noOverflow(page)).toBe(true);
  expect(await violations(page)).toEqual([]);

  await page.locator('[data-piece="both"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.opening[data-slot="link"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.locator('[data-test]').click();
  await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
  await expect(page.locator('[data-ledger-item="c"] [data-label]')).toHaveText('Assentos com dois donos');

  await page.evaluate((code) => sessionStorage.setItem('noite', `network look ${code}`), after18);
  await page.goto('/en/war-room/');
  await expect(page.locator('.room h1')).toContainText('7 pm');
  await expect(page.locator('[data-origin]')).toContainText('From 6 pm:');
  const enText = await page.locator('.room').innerText();
  expect(enText).not.toMatch(/Das 18h|recusa|donos|cota|sem linha/i);
});

/** Topologias representativas e cheias de todas as salas (14h a 19h), cobrindo todas as combinações de nós. */
const FULL_ARCHS: { room: RoomId; choices: Choices; key: string }[] = [
  { room: 'machine', choices: { machine: ['replicas', 'cdn'] }, key: '14h-cheia' },
  {
    room: 'database',
    choices: { machine: ['replicas', 'cdn'], database: ['cache', 'pooler'] },
    key: '15h-cache-pooler',
  },
  {
    room: 'database',
    choices: { machine: ['replicas', 'cdn'], database: ['cache', 'copy'] },
    key: '15h-cache-copy',
  },
  {
    room: 'database',
    choices: { machine: ['replicas', 'cdn'], database: ['pooler', 'copy'] },
    key: '15h-pooler-copy',
  },
  {
    room: 'payment',
    choices: { machine: ['replicas', 'cdn'], database: ['cache', 'pooler'], payment: ['queue', 'breaker'] },
    key: '16h30-cheia',
  },
  {
    room: 'payment',
    choices: { machine: ['replicas'], database: ['copy', 'pooler'], payment: ['queue', 'breaker'] },
    key: '16h30-copy-pooler',
  },
  {
    room: 'charge',
    choices: {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
    },
    key: '18h-cheia',
  },
  {
    room: 'charge',
    choices: {
      machine: ['replicas'],
      database: ['copy', 'pooler'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
    },
    key: '18h-copy-cheia',
  },
  {
    room: 'network',
    choices: {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
      network: ['both'],
    },
    key: '19h-cheia-both',
  },
  {
    room: 'network',
    choices: {
      machine: ['replicas'],
      database: ['cache', 'copy'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
      network: ['quota'],
    },
    key: '19h-cheia-quota',
  },
];

for (const [width, height] of [
  [1440, 900],
  [768, 1024],
  [390, 844],
] as const) {
  test(`nenhum rótulo cruza outro rótulo nem bloco alheio nas arquiteturas cheias (${width}x${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
    await page.goto('/sala-de-guerra/');

    const failures: string[] = [];
    for (const { room, choices, key } of FULL_ARCHS) {
      const code = encode(choices);
      await page.evaluate((value) => sessionStorage.setItem('noite', value), `${room} result ${code}`);
      await page.reload();
      await expect(page.locator('.room')).toBeVisible();
      const hits = await page.evaluate(() => {
        const nodes = [...document.querySelectorAll<HTMLElement>('.room .node')].map((el) => {
          const id = el.dataset['node'] ?? '';
          const tag = el.querySelector<HTMLElement>('.tag')!.getBoundingClientRect();
          const faces = el.querySelector<HTMLElement>('.faces')!.getBoundingClientRect();
          return { id, tag, faces };
        });
        const area = (a: DOMRect, b: DOMRect) => {
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          return w > 1 && h > 1 ? Math.round(w * h) : 0;
        };
        const bad: string[] = [];
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i]!;
            const b = nodes[j]!;
            const tt = area(a.tag, b.tag);
            if (tt > 0) bad.push(`tag(${a.id})×tag(${b.id})=${tt}`);
          }
          for (let j = 0; j < nodes.length; j += 1) {
            if (i === j) continue;
            const a = nodes[i]!;
            const b = nodes[j]!;
            const tf = area(a.tag, b.faces);
            if (tf > 0) bad.push(`tag(${a.id})×box(${b.id})=${tf}`);
          }
        }
        return bad;
      });
      if (hits.length > 0) failures.push(`${key}: ${hits.join(', ')}`);
    }
    expect(failures, `${FULL_ARCHS.length} arquiteturas em ${width}x${height}`).toEqual([]);
  });
}

test('todas as salas cabem em 1440x900 em todos os passos e 390x844 mantém Seguir e Refazer à vista', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
  const byRoom: Record<RoomId, Choices> = {
    machine: { machine: ['replicas', 'cdn'] },
    database: { machine: ['replicas', 'cdn'], database: ['cache', 'pooler'] },
    payment: { machine: ['replicas', 'cdn'], database: ['cache', 'pooler'], payment: ['queue', 'breaker'] },
    charge: {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
    },
    network: {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
      payment: ['queue', 'breaker'],
      charge: ['key', 'saga'],
      network: ['both'],
    },
    door: {},
  };
  const roomsToCheck: RoomId[] = ['machine', 'database', 'payment', 'charge', 'network'];

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/sala-de-guerra/');
  await expect(page.locator('flow-night[data-live]')).toBeVisible();
  for (const room of roomsToCheck) {
    const code = encode(byRoom[room]);
    for (const step of ['look', 'build', 'result'] as const) {
      await page.evaluate((value) => sessionStorage.setItem('noite', value), `${room} ${step} ${code}`);
      await page.reload();
      await expect(page.locator('.room')).toBeVisible();
      await expect(page.locator('.room')).toHaveAttribute('data-step', step);
      const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(scrollHeight, `${room} ${step} em 1440x900`).toBeLessThanOrEqual(900);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const room of roomsToCheck) {
    const code = encode(byRoom[room]);
    await page.evaluate((value) => sessionStorage.setItem('noite', value), `${room} result ${code}`);
    await page.reload();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'result');
    const nextBox = await page.locator('[data-next]').boundingBox();
    const redoBox = await page.locator('[data-redo]').boundingBox();
    expect(nextBox, `${room} Seguir`).not.toBeNull();
    expect(redoBox, `${room} Refazer`).not.toBeNull();
    expect(nextBox!.y + nextBox!.height, `${room} Seguir visível em 390x844`).toBeLessThanOrEqual(844);
    expect(redoBox!.y + redoBox!.height, `${room} Refazer visível em 390x844`).toBeLessThanOrEqual(844);
  }
});

test.describe('achados 2 e 3: portas no celular e proximidade de rótulos', () => {
  test('16h30 e 18h por toque em 390x844 com arquitetura cheia: portas >= 52 px e chamados recolhidos', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const page = await context.newPage();
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push(m.text());
    });

    const checkPortSpacing = async (label: string) => {
      const centers = await page.locator('.opening[data-port]').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            id: el.getAttribute('data-port') ?? '',
            x: r.left + r.width / 2,
            y: r.top + r.height / 2,
          };
        }),
      );
      for (let i = 0; i < centers.length; i += 1) {
        for (let j = i + 1; j < centers.length; j += 1) {
          const d = Math.hypot(centers[i]!.x - centers[j]!.x, centers[i]!.y - centers[j]!.y);
          expect(d, `${label}: ${centers[i]!.id}↔${centers[j]!.id}`).toBeGreaterThanOrEqual(52);
        }
      }
    };

    // Começa às 16h30 com arquitetura cheia das 14h e 15h (réplicas + CDN, cache + pooler).
    const base1630: Choices = {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
    };
    await page.goto('/sala-de-guerra/');
    await page.evaluate((v) => sessionStorage.setItem('noite', v), `payment build ${encode(base1630)}`);
    await page.reload();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');

    // Liga circuit breaker + fila (queue -> 2 ligações por toque).
    await page.locator('[data-piece="breaker"]').tap();
    await page.locator('.opening[data-slot="call"]').tap();
    await page.locator('[data-piece="queue"]').tap();
    await page.locator('.opening[data-slot="behind"]').tap();
    await checkPortSpacing('16h30 queue');
    await page.locator('.opening[data-port="app"]').tap();
    await page.locator('.opening[data-port="queue"]').tap();
    await page.locator('.opening[data-port="worker"]').tap();
    await page.locator('.opening[data-port="payment"]').tap();
    await expect(page.locator('[data-piece="queue"]')).toHaveAttribute('aria-pressed', 'true');

    // Vai às 18h e completa TODAS as ligações (key e saga) por toque.
    const base1800: Choices = {
      ...base1630,
      payment: ['breaker', 'queue'],
    };
    await page.evaluate((v) => sessionStorage.setItem('noite', v), `charge build ${encode(base1800)}`);
    await page.reload();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
    await expect(page.locator('[data-tickets]')).toBeVisible();

    await page.locator('[data-piece="key"]').tap();
    await page.locator('.opening[data-slot="charge"]').tap();
    await expect(page.locator('[data-tickets]')).toBeHidden();
    await checkPortSpacing('18h key');
    await page.locator('.opening[data-port="worker"]').tap();
    await page.locator('.opening[data-port="keys"]').tap();
    await expect(page.locator('[data-piece="key"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-tickets]')).toBeVisible();

    await page.locator('[data-piece="saga"]').tap();
    await page.locator('.opening[data-slot="undo"]').tap();
    await expect(page.locator('[data-tickets]')).toBeHidden();
    await checkPortSpacing('18h saga');
    await page.locator('.opening[data-port="database"]').tap();
    await page.locator('.opening[data-port="saga"]').tap();
    await page.locator('.opening[data-port="saga"]').tap();
    await page.locator('.opening[data-port="payment"]').tap();
    await expect(page.locator('[data-piece="saga"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-tickets]')).toBeVisible();

    expect(errs).toEqual([]);
    await context.close();
  });

  test('rótulos ficam mais perto do próprio bloco do que de qualquer outro em 390, 768 e 1440', async ({
    page,
  }) => {
    const full19: Choices = {
      machine: ['replicas', 'cdn'],
      database: ['cache', 'pooler'],
      payment: ['breaker', 'queue'],
      charge: ['key', 'saga'],
      network: ['quota'],
    };
    await page.goto('/sala-de-guerra/');
    for (const [width, height] of [
      [1440, 900],
      [768, 1024],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate((v) => sessionStorage.setItem('noite', v), `network build ${encode(full19)}`);
      await page.reload();
      await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');
      await settled(page);

      // No celular, nomes curtos sem "Conexões compartilhadas" nem "aguardando teste" nos nós.
      if (width < 640) {
        const names = await page.locator('.node [data-name]').allTextContents();
        expect(names.join(' ')).not.toContain('compartilhadas');
      }
      const metrics = await page.locator('.node [data-metric]').allTextContents();
      expect(metrics.join(' ')).not.toContain('aguardando teste');

      // Cada rótulo fica mais perto do próprio bloco do que de qualquer outro bloco.
      const items = await page.locator('.node').evaluateAll((els) =>
        els.map((el) => {
          const id = el.getAttribute('data-node') ?? '';
          const tag = el.querySelector('.tag')!.getBoundingClientRect();
          const faces = el.querySelector('.faces')!.getBoundingClientRect();
          return { id, tag, faces };
        }),
      );
      const centerToBox = (
        t: { left: number; top: number; right: number; bottom: number },
        b: { left: number; top: number; right: number; bottom: number },
      ) => {
        const cx = (t.left + t.right) / 2;
        const cy = (t.top + t.bottom) / 2;
        const dx = Math.max(0, b.left - cx, cx - b.right);
        const dy = Math.max(0, b.top - cy, cy - b.bottom);
        return Math.hypot(dx, dy);
      };
      for (const a of items) {
        const own = centerToBox(a.tag, a.faces);
        for (const b of items) {
          if (a.id === b.id) continue;
          const other = centerToBox(a.tag, b.faces);
          expect(own, `${width}x${height} ${a.id} mais perto de ${b.id}`).toBeLessThan(other);
        }
      }
    }
  });
});

/** Palavras que a pessoa vê antes de poder agir (instrumentos, relógios da barra e desenho não contam). */
const visibleWords = (page: Page, selector: string) =>
  page.evaluate((query) => {
    let total = 0;
    for (const root of document.querySelectorAll(query)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement!;
        if (parent.closest('.sr-only')) continue;
        if (!parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        total += (node.textContent ?? '').split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
      }
    }
    return total;
  }, selector);

for (const path of ['/sala-de-guerra/', '/en/war-room/']) {
  test(`até 45 palavras antes da primeira ação em cada sala e 60 às 19h58 (${path})`, async ({ page }) => {
    const base: Choices = {
      machine: ['replicas'],
      database: [],
      payment: ['queue'],
      charge: ['key'],
      network: ['refuse'],
    };
    await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
    await page.goto(path);
    expect(await visibleWords(page, '[data-stop="entrance"]'), 'entrada').toBeLessThanOrEqual(45);
    const over: string[] = [];
    for (const room of ['machine', 'database', 'payment', 'charge', 'network', 'door'] as const) {
      // Só as salas anteriores estão decididas, como numa partida de verdade.
      const before = Object.fromEntries(
        Object.entries(base).slice(
          0,
          Math.max(0, ['machine', 'database', 'payment', 'charge', 'network', 'door'].indexOf(room)),
        ),
      ) as Choices;
      await page.evaluate((v) => sessionStorage.setItem('noite', v), `${room} look ${encode(before)}`);
      await page.reload();
      const door = room === 'door';
      await expect(page.locator(door ? '[data-stop="door"]' : '.room')).toBeVisible();
      await settled(page);
      const count = await visibleWords(
        page,
        door ? '[data-stop="door"]' : '.room .voice h1, .room .said, .room .panel.look, .room .tickets',
      );
      if (count > (door ? 60 : 45)) over.push(`${room}: ${count}`);
    }
    expect(over).toEqual([]);
  });
}

test('encaixe errado explica sem soltar a peça, e o teste vazio diz que nada foi posto', async ({ page }) => {
  await openBuild(page);
  await page.locator('[data-piece="cdn"]').click();
  await page.locator('.opening[data-slot="app"]').click();
  await expect(page.locator('.opening[data-slot="front"]')).toBeVisible();
  await expect(page.locator('[data-hint]')).not.toBeEmpty();
  await page.locator('.opening[data-slot="front"]').click();
  await expect(page.locator('[data-piece="cdn"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-piece="cdn"]').click();
  await page.locator('[data-test]').click();
  await page.locator('[data-skip]').click();
  await expect(page.locator('[data-results]')).toContainText('Nada foi posto no desenho.');
});

test('Seguir continua sendo o botão principal com o ponteiro em cima', async ({ page }) => {
  await openBuild(page);
  await page.locator('[data-test]').click();
  await page.locator('[data-skip]').click();
  const paint = (selector: string) =>
    page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.locator('[data-next]').hover();
  await settled(page);
  expect(await paint('[data-next]')).toBe('rgb(255, 255, 255)');
  await page.locator('[data-redo]').hover();
  await settled(page);
  expect(await paint('[data-redo]')).not.toBe('rgb(255, 255, 255)');
});

test.describe('18h no celular: os chamados têm lugar próprio', () => {
  const before: Record<string, Choices> = {
    'arquitetura cheia': {
      machine: ['replicas'],
      database: ['cache'],
      payment: ['queue', 'breaker'],
    },
    'arquitetura simples': { machine: ['bigger'], database: ['connections'], payment: ['retry'] },
  };
  for (const [name, choices] of Object.entries(before))
    for (const path of ['/sala-de-guerra/', '/en/war-room/'])
      for (const step of ['look', 'build', 'result'] as const)
        test(`${path} ${step}, ${name}`, async ({ page }) => {
          await page.setViewportSize({ width: 390, height: 844 });
          await page.addInitScript(() => localStorage.setItem('movimento', 'pausado'));
          await page.goto(path);
          const done = step === 'result' ? { ...choices, charge: ['key' as const] } : choices;
          await page.evaluate(
            (value) => sessionStorage.setItem('noite', value),
            `charge ${step} ${encode(done)}`,
          );
          await page.reload();
          await expect(page.locator('.room')).toHaveAttribute('data-step', step);
          await expect(page.locator('[data-tickets]')).toBeVisible();
          await settled(page);
          const problems = await page.evaluate(() => {
            const box = (element: Element) => element.getBoundingClientRect();
            const gap = (a: DOMRect, b: DOMRect) =>
              Math.hypot(
                Math.max(0, a.left - b.right, b.left - a.right),
                Math.max(0, a.top - b.bottom, b.top - a.bottom),
              );
            const found: string[] = [];
            const board = box(document.querySelector('.board')!);
            const tickets = box(document.querySelector('[data-tickets]')!);
            if (tickets.bottom > board.top + 0.5) found.push('chamados dentro do desenho');
            const nodes = [...document.querySelectorAll<HTMLElement>('.board .node')];
            for (const node of nodes) {
              const faces = node.querySelector('.faces');
              const tag = node.querySelector('.tag');
              if (!faces || !tag) continue;
              if (gap(tickets, box(faces)) === 0) found.push(`${node.dataset['node']} coberto`);
              const distance = gap(box(tag), box(faces));
              if (distance > 24) found.push(`${node.dataset['node']} com nome a ${Math.round(distance)}px`);
            }
            return found;
          });
          expect(problems).toEqual([]);
          if (step === 'look') {
            const action = (await page.locator('[data-build]').boundingBox())!;
            expect(action.y + action.height, '"Ver as peças" na primeira tela').toBeLessThanOrEqual(844);
          }
        });
});

test('16h30: a recapitulação preserva CDN e Redis no meio da frase', async ({ page }) => {
  const code = encode({ machine: ['replicas', 'cdn'], database: ['cache'] });
  for (const [path, names] of [
    ['/sala-de-guerra/', ['CDN', 'cache com Redis', 'dez réplicas']],
    ['/en/war-room/', ['CDN', 'Redis cache', 'ten replicas']],
  ] as const) {
    await page.goto(path);
    await page.evaluate((value) => sessionStorage.setItem('noite', value), `payment look ${code}`);
    await page.reload();
    for (const name of names) await expect(page.locator('[data-origin]')).toContainText(name);
  }
});

for (const [path, again, keep, wipe, size] of [
  ['/sala-de-guerra/', 'Recomeçar', 'Continuar jogando', 'Recomeçar do zero', { width: 1440, height: 900 }],
  ['/en/war-room/', 'Restart', 'Keep playing', 'Restart from scratch', { width: 360, height: 780 }],
] as const) {
  test(`recomeçar do zero pede confirmação e apaga a partida (${path})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(path);
    const button = page.locator('header').getByRole('button', { name: again });
    await expect(button).toBeHidden();
    const code = encode({ machine: ['replicas'] });
    await page.evaluate((value) => sessionStorage.setItem('noite', `database build ${value}`), code);
    await page.reload();
    await expect(page.locator('.room')).toHaveAttribute('data-step', 'build');

    // Desistir não muda nada e devolve o foco.
    await button.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: keep })).toBeFocused();
    expect(await violations(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    expect(await page.evaluate(() => sessionStorage.getItem('noite'))).toContain(code);

    await button.click();
    await dialog.getByRole('button', { name: wipe }).click();
    await expect(page.locator('[data-stop="entrance"]')).toBeVisible();
    await expect(page.locator('[data-stop="entrance"] h1')).toBeFocused();
    await expect(button).toBeHidden();
    expect(await page.evaluate(() => sessionStorage.getItem('noite'))).toBe('');

    // A partida nova nasce vazia.
    await page.locator('[data-enter="silent"]').click();
    await expect(page.locator('.room h1')).toContainText(path === '/en/war-room/' ? '2 pm' : '14h');
    await expect(page.locator('[data-money]')).toHaveText(path === '/en/war-room/' ? 'R$30k' : 'R$ 30 mil');
    expect(await noOverflow(page)).toBe(true);
  });
}

test('com a pergunta de recomeçar aberta, o relógio das 20h espera', async ({ page }) => {
  const code = encode({
    machine: ['replicas'],
    database: ['cache'],
    payment: ['breaker'],
    charge: ['key'],
    network: ['refuse'],
    door: ['waiting'],
  });
  await page.goto('/sala-de-guerra/');
  await page.evaluate((value) => sessionStorage.setItem('noite', `opening look ${value}`), code);
  await page.reload();
  const clock = page.locator('[data-opening-clock]');
  await expect(clock).not.toHaveText('20h');
  await page.locator('header').getByRole('button', { name: 'Recomeçar' }).click();
  const stopped = await clock.textContent();
  await page.waitForTimeout(6000);
  await expect(clock).toHaveText(stopped!);
  await page.getByRole('button', { name: 'Continuar jogando' }).click();
  await expect(clock).not.toHaveText(stopped!, { timeout: 10_000 });
});

test('som: cada gesto do jogo tem o seu efeito', async ({ page }) => {
  await page.addInitScript(() => {
    const heard: string[] = [];
    (window as unknown as { __cues: string[] }).__cues = heard;
    document.addEventListener('night-cue', (event) => heard.push((event as CustomEvent<string>).detail));
  });
  const heard = () => page.evaluate(() => (window as unknown as { __cues: string[] }).__cues);
  const hears = (cue: string) => expect.poll(heard).toContain(cue);

  await page.goto('/sala-de-guerra/');
  await page.locator('[data-enter="sound"]').click();
  await expect(page.locator('.room')).toBeVisible();
  await hears('on');
  await hears('hour');

  await page.locator('[data-build]').click();
  await hears('click');
  await page.locator('[data-piece="replicas"]').click();
  await hears('pick');
  await page.locator('.opening[data-slot="app"]').click();
  await hears('fit');
  await page.locator('[data-piece="replicas"]').click();
  await hears('remove');

  await page.locator('[data-test]').click();
  await hears('test');

  await page.locator('[data-sound]').click();
  await hears('off');

  // Um efeito por gesto: ligar não repete, e o botão com som próprio não soa também como botão.
  const all = await heard();
  expect(all.filter((cue) => cue === 'on')).toHaveLength(1);
  expect(all.filter((cue) => cue === 'click')).toHaveLength(1);

  // Desligado, mais nenhum gesto soa.
  await page.locator('[data-skip]').click();
  expect(await heard()).toHaveLength(all.length);
});
