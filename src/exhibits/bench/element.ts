import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { ease } from '../../lib/ease';
import type { Flow } from '../../lib/flow';
import { motionAllowed, onMotionChange, runWhileVisible } from '../../lib/motion';
import {
  BLOCK_SHARE,
  MARK,
  MAX_CAPACITY,
  PITCH,
  TRANSITION,
  blockWidth,
  evaluate,
  gatesFor,
  locate,
  paceAt,
  settledFlow,
  type Layout,
} from './model';
import { describe } from './text';

const APPROACH = 0.12;
const initial = evaluate(null);

class FlowBench extends Exhibit {
  private readonly line = find<HTMLElement>(this, '.line');
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private readonly result = find<HTMLElement>(this, '.result');
  private readonly reset = find<HTMLButtonElement>(this, '[data-reset]');
  private readonly items = [...this.querySelectorAll('li')].map((item) => ({
    item,
    strip: find<HTMLElement>(item, '.strip'),
    block: find<HTMLElement>(item, '.block'),
    capacity: find<HTMLElement>(item, '[data-capacity]'),
    button: find<HTMLButtonElement>(item, 'button'),
  }));

  private state = initial;
  /** Capacidades desenhadas, que se aproximam das escolhidas. */
  private shown = [...initial.capacities];
  private sinceChoice = Infinity;
  private layout!: Layout;
  private height = 0;
  private flow!: Flow;
  private context: CanvasRenderingContext2D | null = null;

  protected start(signal: AbortSignal): void {
    this.items.forEach(({ button }, index) => {
      button.addEventListener('click', () => this.reinforce(this.state.reinforced === index ? null : index), {
        signal,
      });
    });
    this.reset.addEventListener(
      'click',
      () => {
        this.reinforce(null);
        this.items[0]?.button.focus();
      },
      { signal },
    );
    this.measure();
    if (this.context) this.querySelectorAll('.still').forEach((still) => still.remove());
    onResize(this.line, () => this.measure(), signal);
    onMotionChange(() => !motionAllowed() && this.sinceChoice < TRANSITION && this.settle(), signal);
    runWhileVisible(this.line, (dt) => this.tick(dt), signal);
  }

  private reinforce(index: number | null): void {
    const queueHadMoved = this.state.bottleneck !== initial.bottleneck;
    this.state = evaluate(index);
    this.result.textContent = describe(this.state, this.locale);
    this.reset.disabled = index === null;
    this.items.forEach(({ item, capacity, button }, i) => {
      const value = this.state.capacities[i] ?? 0;
      item.dataset['jam'] = String(i === this.state.bottleneck);
      item.style.setProperty('--capacity', String(value / MAX_CAPACITY));
      capacity.textContent = String(value);
      button.setAttribute('aria-pressed', String(i === index));
    });
    if (!motionAllowed()) {
      this.settle();
      return;
    }
    // Só um reforço vale por vez: a comparação parte sempre da linha original.
    if (queueHadMoved) this.flow = settledFlow(this.layout, initial.capacities);
    this.sinceChoice = 0;
  }

  private measure(): void {
    const line = this.line.getBoundingClientRect();
    const strips = this.items.map(({ strip }) => strip.getBoundingClientRect());
    this.layout = {
      rows: strips.map(({ left, right, top }) => ({
        left: left - line.left,
        right: right - line.left,
        top: top - line.top,
      })),
      width: line.width,
      stacked: strips[0]?.top !== strips[1]?.top,
      lanes: Math.floor(((strips[0]?.height ?? 0) + PITCH - MARK) / PITCH),
    };
    this.height = line.height;
    this.context = fitCanvas(this.canvas, line.width, line.height);
    this.settle();
  }

  private settle(): void {
    this.sinceChoice = Infinity;
    this.shown = [...this.state.capacities];
    this.resizeBlocks();
    this.flow = settledFlow(this.layout, this.shown);
    this.draw();
  }

  private tick(dt: number): void {
    const { capacities } = this.state;
    if (this.shown.some((value, i) => Math.abs(value - (capacities[i] ?? value)) > 0.01)) {
      this.shown = this.shown.map((value, i) => ease(value, capacities[i] ?? value, dt, APPROACH));
      this.resizeBlocks();
    }
    this.flow.advance(gatesFor(this.layout, this.shown), dt * paceAt(this.sinceChoice));
    this.sinceChoice += dt;
    this.draw();
  }

  private resizeBlocks(): void {
    this.items.forEach(({ block }, i) => {
      block.style.width = `${((this.shown[i] ?? 0) * BLOCK_SHARE * 100) / MAX_CAPACITY}%`;
    });
  }

  private draw(): void {
    const { context, flow, layout } = this;
    if (!context) return;
    // Dentro do gargalo a marca não é desenhada: passaria por cima da palavra escrita no bloco.
    const jam = this.state.bottleneck;
    const jamRow = layout.stacked ? jam : 0;
    const jamEnd = layout.rows[jam]?.right ?? 0;
    const jamStart = jamEnd - blockWidth(layout, jam, this.shown[jam] ?? 0);

    context.clearRect(0, 0, layout.width, this.height);
    for (let mark = 0; mark < flow.count; mark++) {
      const { x, row } = locate(layout, flow.position[mark] ?? 0);
      if (row === jamRow && x > jamStart - MARK && x < jamEnd) continue;
      context.fillRect(x, (layout.rows[row]?.top ?? 0) + flow.laneOf(mark) * PITCH, MARK, MARK);
    }
  }
}

customElements.define('flow-bench', FlowBench);
