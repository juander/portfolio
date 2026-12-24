import { find, fitCanvas, onResize } from '../lib/dom';
import { motionAllowed } from '../lib/motion';
import { drawingOf, places, type Drawing, type DrawnNode, type NodeId } from './board';
import { nodeOfLoss, type OpeningEvent, type TimelineStep } from './closing-model';
import {
  GAP,
  LINK_DASHES,
  SETTLED,
  Stream,
  applyTagLayout,
  boxOf,
  drawBrokenLink,
  drawTagLeaders,
  figureOf,
  intersectArea,
  isTagAbove,
  rectDistance,
  routesOf,
  shortNodeName,
  spotOf,
  standOf,
  viewOf,
  type Rect,
  type TagLeader,
  type View,
} from './scene';
import { REPLICAS, piecesOf, type Choices, type Panel, type Strain } from './model';
import { count, percent, type PlayText } from './text';

/** Abaixo desta largura de palco (celular) o rótulo do evento é curto. */
const PHONE_BOARD = 560;

interface Point {
  x: number;
  y: number;
}

/** O fio mais curto entre o rótulo e o bloco. */
const leaderOf = (chip: Rect, goal: Rect): { from: Point; to: Point } => {
  const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  const to = {
    x: between((chip.left + chip.right) / 2, goal.left, goal.right),
    y: between((chip.top + chip.bottom) / 2, goal.top, goal.bottom),
  };
  return { from: { x: between(to.x, chip.left, chip.right), y: between(to.y, chip.top, chip.bottom) }, to };
};

/** Quantos blocos o fio atravessa. */
const crossed = ({ from, to }: { from: Point; to: Point }, faces: Rect[]): number =>
  faces.filter((face) =>
    Array.from({ length: 16 }, (_, step) => (step + 0.5) / 16).some((t) => {
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      return x > face.left && x < face.right && y > face.top && y < face.bottom;
    }),
  ).length;

interface PlacedNode {
  item: HTMLElement;
  faces: HTMLElement;
  tag: HTMLElement;
  metric: HTMLElement;
  node: DrawnNode;
}

/**
 * Desenho ao vivo da simulação das 20h. Reusa `board.ts` e `scene.ts`, destaca o alvo de cada evento
 * (escurecendo o resto com rótulo preso ao nó) e para a câmera no nó que cedeu em caso de queda.
 */
export class ClosingScene {
  private readonly stage: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly list: HTMLElement;
  private readonly callout: HTMLElement;
  private readonly calloutHead: HTMLElement;
  private readonly calloutBody: HTMLElement;
  private readonly leader = document.createElement('i');
  private readonly figures: Record<string, HTMLTemplateElement>;

  private choices: Choices = {};
  private drawing: Drawing = { nodes: [], links: [] };
  private view!: View;
  private width = 0;
  private height = 0;
  private nodes = new Map<NodeId, PlacedNode>();
  private tagLeaders: TagLeader[] = [];
  private streams: Stream[] = [];
  private activeStep: TimelineStep | null = null;
  private focusedNode: NodeId | null = null;
  private zoomNode: NodeId | null = null;
  private failing = 0;

  constructor(
    private readonly board: HTMLElement,
    private readonly root: HTMLElement,
    private readonly words: PlayText,
    signal: AbortSignal,
  ) {
    this.stage = find(board, '[data-opening-stage]');
    this.canvas = find<HTMLCanvasElement>(board, 'canvas');
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D indisponível.');
    this.context = context;
    this.list = find(board, '.nodes');
    this.callout = find(board, '[data-closing-callout]');
    this.calloutHead = find(this.callout, '[data-closing-callout-head]');
    this.calloutBody = find(this.callout, '[data-closing-callout-body]');
    this.figures = Object.fromEntries(
      [...root.querySelectorAll<HTMLTemplateElement>('template[data-figure]')].map((tpl) => [
        tpl.dataset['figure'] ?? '',
        tpl,
      ]),
    );
    this.leader.className = 'closing-leader';
    this.leader.hidden = true;
    this.callout.before(this.leader);
    signal.addEventListener('abort', () => this.leader.remove(), { once: true });
    onResize(board, () => this.layout(), signal);
  }

  /** No celular, o rótulo junto do nó leva só o título; a explicação fica na legenda. */
  get short(): boolean {
    return this.width > 0 && this.width < PHONE_BOARD;
  }

  /** Monta a arquitetura da noite e posiciona nós e marcas. */
  mount(choices: Choices): void {
    this.choices = choices;
    this.drawing = drawingOf(choices, 'network');
    this.focusedNode = null;
    this.zoomNode = null;
    this.activeStep = null;
    this.failing = 0;
    this.board.removeAttribute('data-spotlight');
    this.board.removeAttribute('data-collapsed');
    this.stage.style.transform = '';
    this.callout.hidden = true;
    this.leader.hidden = true;
    this.buildNodes();
    this.layout();
    for (const stream of this.streams) stream.advance(SETTLED);
    this.draw();
  }

  private buildNodes(): void {
    this.list.replaceChildren();
    this.nodes.clear();
    const tpl = find<HTMLTemplateElement>(this.root, 'template[data-stamp="node"]');
    for (const node of this.drawing.nodes) {
      const item = (tpl.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
      item.dataset['node'] = node.id;
      if (isTagAbove(node.id)) item.dataset['above'] = '';
      const faces = find<HTMLElement>(item, '.faces');
      const tag = find<HTMLElement>(item, '.tag');
      const name = find<HTMLElement>(item, '[data-name]');
      const metric = find<HTMLElement>(item, '[data-metric]');
      const label = this.words.nodes[node.id];
      name.textContent = node.count > 1 ? this.words.ui.copies(node.count, label) : label;
      const fig = this.figures[figureOf[node.id]];
      const copies = node.id === 'crowd' ? 3 : node.count;
      for (let i = 0; i < copies; i += 1) {
        const span = document.createElement('span');
        if (fig) span.append(fig.content.cloneNode(true));
        faces.append(span);
      }
      this.list.append(item);
      this.nodes.set(node.id, { item, faces, tag, metric, node });
    }
  }

  /** Recalcula posições na tela quando o container muda de tamanho. */
  layout(): void {
    const rect = this.board.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = rect.width;
    this.height = rect.height;
    fitCanvas(this.canvas, this.width, this.height);
    const usedRows = this.drawing.nodes.map(({ id }) => places[id].row);
    const rows: [number, number] = [Math.min(...usedRows), Math.max(...usedRows)];
    this.view = viewOf({ width: this.width, height: this.height }, rows);
    this.board.toggleAttribute('data-stacked', this.view.stacked);

    for (const [id, placed] of this.nodes) {
      const spot = standOf(this.view, id);
      const box = boxOf(placed.node, this.view, spot.scale);
      const name = find<HTMLElement>(placed.item, '[data-name]');
      const label = this.words.nodes[id];
      name.textContent =
        this.view.stacked || this.width < 780
          ? shortNodeName(id, this.words.lang, placed.node.count)
          : placed.node.count > 1
            ? this.words.ui.copies(placed.node.count, label)
            : label;
      placed.item.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
      placed.faces.style.width = `${box.width.toFixed(1)}px`;
      placed.faces.style.height = `${box.height.toFixed(1)}px`;
      placed.faces.style.setProperty('--columns', String(box.columns));
      placed.faces.style.setProperty('--gap', `${(GAP * spot.scale).toFixed(1)}px`);
      placed.item.style.setProperty('--half', `${(box.height / 2).toFixed(1)}px`);
      placed.item.style.setProperty('--wide', `${(box.width / 2).toFixed(1)}px`);
      placed.item.style.setProperty('--rise', `${(14 * spot.scale).toFixed(1)}px`);
    }

    const half = (id: NodeId) => {
      const placed = this.nodes.get(id);
      if (!placed) return 40;
      const box = boxOf(placed.node, this.view, 1);
      return (this.view.stacked ? box.height : box.width) / 2;
    };
    const old = new Map(this.streams.map((s) => [s.route.traffic, s]));
    this.streams = routesOf(this.drawing).map((route) => {
      const stream = new Stream(route, this.view, half);
      const prev = old.get(route.traffic);
      if (prev) stream.follow(prev);
      return stream;
    });

    if (this.activeStep) this.applyStepVisuals(this.activeStep);
    this.layoutTags();
    if (this.zoomNode) this.applyZoom(this.zoomNode);
    if (this.focusedNode && !this.callout.hidden) this.positionCallout(this.focusedNode);
    this.draw();
  }

  private layoutTags(): void {
    if (!this.view || !this.width || !this.height || !this.nodes.size) return;
    const list = [...this.nodes.values()].map(({ node, tag }) => {
      const spot = standOf(this.view, node.id);
      const box = boxOf(node, this.view, spot.scale);
      return {
        id: node.id,
        x: spot.x,
        y: spot.y,
        halfW: box.width / 2,
        halfH: box.height / 2,
        tag,
      };
    });
    this.tagLeaders = applyTagLayout({ width: this.width, height: this.height }, list, this.view.stacked);
  }

  /** Atualiza métricas nos nós, fluxo das marcas e destaque de evento para o minuto atual. */
  show(step: TimelineStep, calloutText: { head: string; body: string } | null): void {
    this.activeStep = step;
    this.applyStepVisuals(step);

    const event: OpeningEvent | null = step.event;
    if (event && calloutText) {
      this.focusedNode = event.target;
      this.board.setAttribute('data-spotlight', event.severity);
      for (const [id, placed] of this.nodes) {
        const isTarget = id === event.target;
        const isRelated = event.related.includes(id);
        placed.item.dataset['focus'] = isTarget ? 'target' : isRelated ? 'related' : 'dim';
      }
      this.calloutHead.textContent = calloutText.head;
      this.calloutBody.textContent = calloutText.body;
      this.callout.dataset['severity'] = event.severity;
      this.callout.hidden = false;
      this.positionCallout(event.target);
    } else {
      this.focusedNode = null;
      this.board.removeAttribute('data-spotlight');
      for (const placed of this.nodes.values()) delete placed.item.dataset['focus'];
      this.callout.hidden = true;
      this.showNames();
      this.leader.hidden = true;
    }

    this.draw();
  }

  /** Na queda, para a câmera e dá zoom suave no ponto exato que cedeu. */
  freezeAt(node: NodeId, head: string, body: string): void {
    this.zoomNode = node;
    this.focusedNode = node;
    this.board.setAttribute('data-spotlight', 'fail');
    this.board.setAttribute('data-collapsed', '');
    for (const [id, placed] of this.nodes) {
      placed.item.dataset['focus'] = id === node ? 'target' : 'dim';
      placed.item.toggleAttribute('data-failed', id === node);
    }
    this.calloutHead.textContent = head;
    this.calloutBody.textContent = body;
    this.callout.dataset['severity'] = 'fail';
    this.callout.hidden = false;
    this.positionCallout(node);
    if (motionAllowed()) this.applyZoom(node);
    this.draw();
  }

  /** Lido o ponto que cedeu, a câmera volta e a noite segue; o nó continua marcado. */
  release(): void {
    this.zoomNode = null;
    this.board.removeAttribute('data-collapsed');
    this.stage.style.transform = '';
  }

  private applyZoom(node: NodeId): void {
    if (!this.view || !this.width || !this.height) return;
    const { scale, dx, dy } = this.zoomOf(node);
    this.stage.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${scale})`;
  }

  /** Onde o bloco e o nome de um nó aparecem no palco, já com o zoom da queda. */
  private boxesOf(placed: PlacedNode): { faces: Rect; tag: Rect } {
    const spot = standOf(this.view, placed.node.id);
    const box = boxOf(placed.node, this.view, spot.scale);
    const zoom = this.zoomNode && motionAllowed() ? this.zoomOf(this.zoomNode) : { scale: 1, dx: 0, dy: 0 };
    const rect = (left: number, top: number, width: number, height: number): Rect => {
      const x = this.width / 2 + (left + zoom.dx - this.width / 2) * zoom.scale;
      const y = this.height / 2 + (top + zoom.dy - this.height / 2) * zoom.scale;
      return { left: x, top: y, right: x + width * zoom.scale, bottom: y + height * zoom.scale };
    };
    return {
      faces: rect(spot.x - box.width / 2, spot.y - box.height / 2, box.width, box.height),
      tag: rect(
        spot.x + (parseFloat(placed.tag.style.left) || 0),
        spot.y + (parseFloat(placed.tag.style.top) || 0),
        placed.tag.offsetWidth,
        placed.tag.offsetHeight,
      ),
    };
  }

  /**
   * O lugar livre mais perto do alvo, sem cobrir bloco algum; diz se achou. Só o título curto pode tomar o
   * lugar de um nome: o do próprio alvo some enquanto ele estiver ali.
   */
  private pinCallout(node: NodeId, short: boolean): boolean {
    const target = this.nodes.get(node);
    if (!target) return false;
    this.callout.toggleAttribute('data-short', short);
    const goal = this.boxesOf(target).faces;
    const boxes = [...this.nodes.values()].map((placed) => this.boxesOf(placed));
    const faces = boxes.map((box) => box.faces);
    const own = this.boxesOf(target).tag;
    const tags = [...this.nodes.values()]
      .filter((placed) => placed !== target)
      .map((placed) => this.boxesOf(placed).tag);
    const others = faces.filter((face) => intersectArea(face, goal) === 0);
    const edge = 4;
    const step = short ? 4 : 8;
    let best: { cost: number; width: string; chip: Rect } | null = null;
    for (const width of short ? ['11rem', '8rem', '6rem', '14rem'] : ['21rem', '17rem', '14rem']) {
      this.callout.style.cssText = `left:0;top:0;max-width:${width}`;
      const w = this.callout.offsetWidth;
      const h = this.callout.offsetHeight;
      for (let top = edge; top <= this.height - h - edge; top += step) {
        for (let left = edge; left <= this.width - w - edge; left += step) {
          const chip = { left, top, right: left + w, bottom: top + h };
          if (faces.some((face) => intersectArea(chip, face) > 0)) continue;
          const hidden = tags.reduce((sum, tag) => sum + intersectArea(chip, tag), 0);
          if (!short && (hidden > 0 || intersectArea(chip, own) > 0)) continue;
          const cost = hidden * 10 + rectDistance(chip, goal) + crossed(leaderOf(chip, goal), others) * 120;
          if (!best || cost < best.cost) best = { cost, width, chip };
        }
      }
    }
    if (!best && !short) return false;
    // Sem vão nenhum nem para o título (não acontece nos tamanhos testados), fica no alto.
    const chip = best?.chip ?? { left: edge, top: edge, right: edge, bottom: edge };
    this.callout.style.cssText = `left:${chip.left}px;top:${chip.top}px;max-width:${best?.width ?? '11rem'}`;
    target.tag.style.visibility = intersectArea(chip, own) > 0 ? 'hidden' : '';
    this.drawLeader(chip, goal);
    return true;
  }

  /** Fio do rótulo ao bloco, quando o lugar livre não é encostado nele. */
  private drawLeader(chip: Rect, goal: Rect): void {
    const { from, to } = leaderOf(chip, goal);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    this.leader.hidden = length < 6;
    this.leader.style.cssText = `left:${from.x.toFixed(1)}px;top:${from.y.toFixed(1)}px;width:${length.toFixed(1)}px;transform:rotate(${Math.atan2(to.y - from.y, to.x - from.x).toFixed(3)}rad)`;
  }

  private zoomOf(node: NodeId): { scale: number; dx: number; dy: number } {
    const spot = standOf(this.view, node);
    // Mantém o enquadramento dentro do palco sem vazar fora da área útil.
    const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value));
    return {
      scale: this.view.stacked ? 1.22 : 1.32,
      dx: limit(this.width / 2 - spot.x, this.width * 0.28),
      dy: limit(this.height / 2 - spot.y, this.height * 0.22),
    };
  }

  private showNames(): void {
    for (const { tag } of this.nodes.values()) tag.style.visibility = '';
  }

  private positionCallout(node: NodeId): void {
    if (!this.view || !this.width || !this.height) return;
    this.showNames();
    // Sem vão para a caixa inteira, fica só o título: a explicação também está na legenda.
    if (this.short || !this.pinCallout(node, false)) this.pinCallout(node, true);
  }

  private applyStepVisuals(step: TimelineStep): void {
    const { minute } = step;
    const { vitals } = minute;
    this.failing = vitals.errors;

    const strainNode = minute.strain ? nodeOfLoss(minute.strain, this.choices) : null;
    const hasReplicas = piecesOf(this.choices).includes('replicas');

    const panel: Panel = {
      rps: minute.rps,
      vitals,
      strain: this.toSceneStrain(minute.strain, minute.restarting),
      buying: minute.buying,
      map: minute.map,
      demand: minute.demand,
      ledger: null,
      machines: hasReplicas ? REPLICAS + (step.warmed ? REPLICAS : 0) : 1,
      measured: true,
    };
    for (const stream of this.streams) stream.aim(panel, false);

    for (const [id, placed] of this.nodes) {
      const jammed = strainNode === id && (minute.served < 0.95 || vitals.errors > 0.05);
      placed.item.toggleAttribute('data-jam', jammed);
      const spans = [...placed.faces.children] as HTMLElement[];

      if (id === 'app') {
        const downAll = minute.served === 0;
        const use = downAll ? 0 : vitals.cpu;
        spans.forEach((span, idx) => {
          const dead = downAll || (step.lost && hasReplicas && idx === spans.length - 1);
          span.style.setProperty('--use', dead ? '0' : use.toFixed(2));
          span.toggleAttribute('data-dead', dead);
        });
        placed.metric.textContent = downAll
          ? this.words.lang === 'pt'
            ? 'fora do ar'
            : 'offline'
          : minute.strain === 'threads'
            ? this.words.ui.threads(
                count(vitals.threads.used, this.words.lang),
                count(vitals.threads.limit, this.words.lang),
              )
            : this.words.ui.cpu(percent(vitals.cpu));
      } else if (id === 'database') {
        spans.forEach((span) => span.style.setProperty('--use', vitals.database.toFixed(2)));
        placed.metric.textContent = this.words.ui.connections(
          count(vitals.connections.used, this.words.lang),
          count(vitals.connections.limit, this.words.lang),
        );
      } else if (id === 'crowd') {
        placed.metric.textContent = this.words.ui.perSecond(count(minute.rps, this.words.lang));
      } else if (id === 'payment') {
        placed.metric.textContent = step.slow ? '8 s' : this.words.lang === 'pt' ? '0,3 s' : '0.3 s';
      } else if (id === 'queue') {
        placed.metric.textContent = this.words.ui.queued(count(minute.processing, this.words.lang));
      } else if (id === 'cache') {
        placed.metric.textContent = step.expired
          ? this.words.lang === 'pt'
            ? 'expirou'
            : 'expired'
          : '95% hit';
      } else if (id === 'far-app') {
        placed.metric.textContent = step.split ? (this.words.lang === 'pt' ? 'isolada' : 'isolated') : '30%';
      } else {
        placed.metric.textContent = '';
      }
    }
    this.layoutTags();
  }

  private toSceneStrain(loss: TimelineStep['minute']['strain'], restarting: boolean): Strain | null {
    if (restarting) return 'down';
    if (
      loss === 'cpu' ||
      loss === 'down' ||
      loss === 'refused-connections' ||
      loss === 'pool' ||
      loss === 'reads' ||
      loss === 'expired' ||
      loss === 'copy' ||
      loss === 'contention' ||
      loss === 'held' ||
      loss === 'storm' ||
      loss === 'threads'
    ) {
      return loss;
    }
    return null;
  }

  /** Avança as marcas em um quadro da animação. */
  tick(dt: number): void {
    if (!this.view || !this.width || !this.height) return;
    if (motionAllowed() && !this.zoomNode) {
      for (const stream of this.streams) stream.advance(dt);
    }
    this.draw();
  }

  private draw(): void {
    const ctx = this.context;
    if (!this.view || !this.width || !this.height) return;
    ctx.clearRect(0, 0, this.width, this.height);

    const dimmed = this.board.hasAttribute('data-spotlight');
    const split = this.activeStep?.split ?? false;

    // Ligações.
    for (const link of this.drawing.links) {
      const from = spotOf(this.view, link.from);
      const to = spotOf(this.view, link.to);
      const broken = split && link.kind === 'region';
      const highlighted =
        this.focusedNode && (link.from === this.focusedNode || link.to === this.focusedNode);

      if (broken) {
        drawBrokenLink(ctx, from, to, 'rgba(255, 255, 255, 0.72)', '#fff');
        continue;
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.lineWidth = highlighted ? 2 : 1;
      ctx.strokeStyle = dimmed && !highlighted ? 'rgba(255, 255, 255, 0.30)' : 'rgba(255, 255, 255, 0.50)';
      ctx.setLineDash(LINK_DASHES[link.kind] ?? []);
      ctx.stroke();
      ctx.restore();
    }

    drawTagLeaders(ctx, this.tagLeaders);

    // Marcas (quadradinhos sólidos = pedidos, vazados = recusados/falhos). A multidão continua visível mesmo em destaque.
    ctx.save();
    ctx.fillStyle = dimmed ? 'rgba(255, 255, 255, 0.78)' : '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.25;
    for (const stream of this.streams) {
      stream.each(this.failing, (x, y, size, fallen) => {
        const s = Math.max(3, size * 0.72);
        if (fallen > 0) {
          ctx.globalAlpha = Math.max(0.15, 1 - fallen);
          ctx.strokeRect(x - s / 2, y - s / 2 + fallen * 22, s, s);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
      });
    }
    ctx.restore();
  }
}
