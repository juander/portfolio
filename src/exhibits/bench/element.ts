import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { ease } from '../../lib/ease';
import { Flow, type Gate } from '../../lib/flow';
import { motionAllowed, runWhileVisible } from '../../lib/motion';
import { DEMAND, MAX_CAPACITY, describe, evaluate, type LineState } from './model';

const MARK = 5;
const PITCH = 9;
/**
 * Marcas por segundo, com as etapas em linha ou empilhadas. O quadrado exagera só no desenho a diferença
 * entre as etapas, para a fila mudar de lugar em segundos; os números da frase vêm do modelo.
 */
const rateOf = (capacity: number, stacked: boolean) => capacity ** 2 * (stacked ? 0.4 : 0.8);
/** Parte da etapa que o bloco ocupa na capacidade máxima; o resto é espaço para a fila. */
const BLOCK_SHARE = 0.6;
/** Depois de uma escolha o tempo corre mais depressa, para o efeito aparecer em segundos. */
const FAST_FORWARD = 5;
const APPROACH = 0.12;

interface Row {
  left: number;
  right: number;
  top: number;
}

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

  private state: LineState = evaluate(null);
  private shown = [...this.state.capacities];
  private rows: Row[] = [];
  private stacked = false;
  private width = 0;
  private flow!: Flow;
  private context!: CanvasRenderingContext2D;
  private haste = 0;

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
    this.querySelectorAll('.still').forEach((still) => still.remove());
    onResize(this.line, () => this.measure(), signal);
    this.measure();
    runWhileVisible(this.line, (dt) => this.tick(dt), signal);
  }

  private reinforce(index: number | null): void {
    this.state = evaluate(index);
    this.result.textContent = describe(this.state);
    this.reset.disabled = index === null;
    this.items.forEach(({ item, capacity, button }, i) => {
      const value = this.state.capacities[i] ?? 0;
      item.dataset['jam'] = String(i === this.state.bottleneck);
      item.style.setProperty('--capacity', String(value / MAX_CAPACITY));
      capacity.textContent = String(value);
      button.setAttribute('aria-pressed', String(i === index));
    });
    if (motionAllowed()) this.haste = FAST_FORWARD;
    else this.settle();
  }

  private measure(): void {
    const line = this.line.getBoundingClientRect();
    const strips = this.items.map(({ strip }) => strip.getBoundingClientRect());
    this.rows = strips.map(({ left, right, top }) => ({
      left: left - line.left,
      right: right - line.left,
      top: top - line.top,
    }));
    this.width = line.width;
    this.stacked = strips.length > 1 && strips[0]?.top !== strips[1]?.top;
    this.context = fitCanvas(this.canvas, line.width, line.height);

    const lanes = Math.floor(((strips[0]?.height ?? 0) + PITCH - MARK) / PITCH);
    const pathLength = this.stacked ? line.width * strips.length : line.width;
    this.flow = new Flow(
      {
        lanes,
        marksPerLane: this.stacked ? Math.round(line.width / 11) : Math.min(24, Math.round(line.width / 62)),
        speed: this.stacked ? 200 : 240,
        pitch: PITCH,
        start: -60,
        end: pathLength + 10,
      },
      this.gates(),
    );
    this.settle();
  }

  private settle(): void {
    this.shown = [...this.state.capacities];
    this.resizeBlocks();
    this.flow.advance(this.gates(), 30);
    this.draw();
  }

  private tick(dt: number): void {
    const { capacities } = this.state;
    if (this.shown.some((value, i) => Math.abs(value - (capacities[i] ?? value)) > 0.01)) {
      this.shown = this.shown.map((value, i) => ease(value, capacities[i] ?? value, dt, APPROACH));
      this.resizeBlocks();
    }
    this.haste *= Math.exp(-dt / 1.2);
    this.flow.advance(this.gates(), dt * (1 + this.haste));
    this.draw();
  }

  private resizeBlocks(): void {
    this.items.forEach(({ block }, i) => {
      block.style.width = `${((this.shown[i] ?? 0) * BLOCK_SHARE * 100) / MAX_CAPACITY}%`;
    });
  }

  private blockWidth(index: number): number {
    const row = this.rows[index];
    return row ? ((row.right - row.left) * BLOCK_SHARE * (this.shown[index] ?? 0)) / MAX_CAPACITY : 0;
  }

  /** A primeira passagem fica fora da tela e representa a chegada de pedidos. */
  private gates(): Gate[] {
    return [
      { at: -20, rate: rateOf(DEMAND, this.stacked) },
      ...this.rows.map((row, i) => ({
        at: (this.stacked ? i * this.width : 0) + row.right - this.blockWidth(i) - PITCH,
        rate: rateOf(this.shown[i] ?? 0, this.stacked),
      })),
    ];
  }

  private draw(): void {
    const { context, flow, rows, width, stacked } = this;
    // Dentro do gargalo a marca não é desenhada: passaria por cima da palavra escrita no bloco.
    const jam = this.state.bottleneck;
    const jamRow = stacked ? jam : 0;
    const jamEnd = rows[jam]?.right ?? 0;
    const jamStart = jamEnd - this.blockWidth(jam);

    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let mark = 0; mark < flow.count; mark++) {
      const position = flow.position[mark] ?? 0;
      const row = stacked ? Math.min(Math.max(Math.floor(position / width), 0), rows.length - 1) : 0;
      const top = rows[row]?.top ?? 0;
      const x = position - row * width;
      if (row === jamRow && x > jamStart - MARK && x < jamEnd) continue;
      context.fillRect(x, top + flow.laneOf(mark) * PITCH, MARK, MARK);
    }
  }
}

customElements.define('flow-bench', FlowBench);
