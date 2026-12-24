import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { ease } from '../../lib/ease';
import type { Flow } from '../../lib/flow';
import { motionAllowed, onMotionChange, runWhileVisible } from '../../lib/motion';
import {
  BLOCK_SHARE,
  MARK,
  MAX_CAPACITY,
  PITCH,
  TOKENS,
  TRANSITION,
  blockWidth,
  evaluate,
  gatesFor,
  locate,
  paceAt,
  settledFlow,
  stations,
  toggle,
  type DecisionId,
  type Layout,
} from './model';
import { describe, text, tokensLeft } from './text';

const APPROACH = 0.14;
/** A ficha viaja no tempo e na curva de redistribuir a fila (--shift e --ease-in-out). */
const TRAVEL: KeyframeAnimationOptions = { duration: 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' };
const initial = evaluate([]);

class FlowBench extends Exhibit {
  private readonly verdict = find<HTMLElement>(this, '.verdict');
  private readonly line = find<HTMLElement>(this, '.line');
  private readonly bar = find<HTMLElement>(this, '.tray');
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private readonly result = find<HTMLElement>(this, '.result');
  private readonly left = find<HTMLElement>(this, '.left');
  private readonly tray = [...this.querySelectorAll<HTMLElement>('.tray .slot')];
  private readonly reset = find<HTMLButtonElement>(this, '[data-reset]');
  private readonly items = [...this.querySelectorAll<HTMLElement>('ol li')].map((item) => ({
    item,
    strip: find<HTMLElement>(item, '.strip'),
    block: find<HTMLElement>(item, '.block'),
    capacity: find<HTMLElement>(item, '[data-capacity]'),
    change: find<HTMLElement>(item, '[data-change]'),
  }));
  private readonly choices = [...this.querySelectorAll<HTMLButtonElement>('[data-decision]')].map(
    (button) => ({
      button,
      id: button.dataset['decision'] as DecisionId,
      promise: button.getAttribute('aria-describedby') ?? '',
      slot: find<HTMLElement>(button, '.slot'),
    }),
  );

  private state = initial;
  /** Capacidades desenhadas, que se aproximam das escolhidas. */
  private shown = [...initial.capacities];
  private sinceChoice = Infinity;
  private layout!: Layout;
  private height = 0;
  private flow!: Flow;
  private context: CanvasRenderingContext2D | null = null;

  protected start(signal: AbortSignal): void {
    for (const { button, id } of this.choices)
      button.addEventListener('click', () => this.choose(toggle(this.state.spent, id)), { signal });
    this.reset.addEventListener(
      'click',
      () => {
        this.choose([]);
        this.choices[0]?.button.focus();
      },
      { signal },
    );
    this.measure();
    if (this.context) this.querySelector('.still')?.remove();
    onResize(this.line, () => this.measure(), signal);
    // A fonte chega depois e pode quebrar a frase das fichas em outra altura.
    onResize(this.bar, () => this.measureBars(), signal);
    onMotionChange(() => !motionAllowed() && this.sinceChoice < TRANSITION && this.settle(), signal);
    runWhileVisible(this.line, (dt) => this.tick(dt), signal);
  }

  private choose(spent: readonly DecisionId[]): void {
    if (spent === this.state.spent) {
      this.left.textContent = text[this.locale].none;
      this.pointToSpent();
      return;
    }
    const before = this.state;
    this.state = evaluate(spent);
    this.result.textContent = describe(before, this.state, this.locale);
    this.left.textContent = tokensLeft(this.state, this.locale);
    this.reset.disabled = !spent.length;
    this.moveTokens();
    this.choices.forEach(({ button, id, promise }) => {
      const pressed = spent.includes(id);
      const unavailable = !pressed && spent.length === TOKENS;
      button.setAttribute('aria-pressed', String(pressed));
      button.setAttribute('aria-disabled', String(unavailable));
      button.setAttribute('aria-describedby', unavailable ? `${promise} sem-ficha` : promise);
    });
    this.items.forEach(({ item, capacity, change }, i) => {
      const value = this.state.capacities[i] ?? 0;
      const difference = value - (stations[i]?.capacity ?? 0);
      item.dataset['jam'] = String(this.state.jams.includes(i));
      item.dataset['went'] = difference > 0 ? 'up' : difference < 0 ? 'down' : '';
      item.style.setProperty('--capacity', String(value / MAX_CAPACITY));
      capacity.textContent = String(value);
      change.textContent = difference ? `, ${text[this.locale].change(difference)}` : '';
    });
    if (motionAllowed()) this.sinceChoice = 0;
    else this.settle();
  }

  /** Cada ficha está na bandeja ou dentro da decisão em que foi gasta. */
  private moveTokens(): void {
    const holds = (slot: HTMLElement) => slot.firstElementChild !== null;
    for (const { id, slot } of this.choices)
      if (holds(slot) && !this.state.spent.includes(id))
        this.moveToken(
          slot,
          this.tray.find((free) => !holds(free)),
        );
    for (const { id, slot } of this.choices)
      if (!holds(slot) && this.state.spent.includes(id)) this.moveToken(this.tray.findLast(holds), slot);
  }

  private moveToken(from: HTMLElement | undefined, to: HTMLElement | undefined): void {
    const token = from?.firstElementChild;
    if (!token || !to) return;
    const start = token.getBoundingClientRect();
    token.getAnimations().forEach((animation) => animation.cancel());
    to.append(token);
    if (!motionAllowed()) return;
    const end = token.getBoundingClientRect();
    token.animate(
      {
        transform: [`translate(${start.x - end.x}px, ${start.y - end.y}px)`, 'none'],
        // Só em viagem ela passa por cima da bandeja, que fica presa no alto da tela estreita.
        zIndex: [2, 2],
      },
      TRAVEL,
    );
  }

  /** Sem ficha livre, as já gastas crescem um pouco: é de lá que uma pode voltar. */
  private pointToSpent(): void {
    if (!motionAllowed()) return;
    for (const { slot } of this.choices)
      slot.firstElementChild?.animate({ transform: ['none', 'scale(1.6)', 'none'] }, TRAVEL);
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
    this.measureBars();
    this.context = fitCanvas(this.canvas, line.width, line.height);
    this.settle();
  }

  /** A altura do que fica preso no alto: onde as fichas param e até onde a frase acompanha. */
  private measureBars(): void {
    this.style.setProperty('--verdict', `${this.verdict.offsetHeight}px`);
    this.style.setProperty('--tray', `${this.bar.offsetHeight}px`);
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
    if (this.shown.some((value, i) => value !== capacities[i])) {
      this.shown = this.shown.map((value, i) => {
        const target = capacities[i] ?? value;
        return Math.abs(value - target) < 0.01 ? target : ease(value, target, dt, APPROACH);
      });
      this.resizeBlocks();
    }
    this.flow.advance(
      gatesFor(this.layout, this.shown, this.flow),
      dt * paceAt(this.layout, this.sinceChoice),
    );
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
    const jams = this.state.jams.map((index) => {
      const end = layout.rows[index]?.right ?? 0;
      return {
        row: layout.stacked ? index : 0,
        start: end - blockWidth(layout, index, this.shown[index] ?? 0) - MARK,
        end,
      };
    });

    context.clearRect(0, 0, layout.width, this.height);
    for (let mark = 0; mark < flow.count; mark++) {
      const { x, row } = locate(layout, flow.position[mark] ?? 0);
      if (jams.some((jam) => row === jam.row && x > jam.start && x < jam.end)) continue;
      context.fillRect(x, (layout.rows[row]?.top ?? 0) + flow.laneOf(mark) * PITCH, MARK, MARK);
    }
  }
}

customElements.define('flow-bench', FlowBench);
