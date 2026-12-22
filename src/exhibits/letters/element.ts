import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { ease } from '../../lib/ease';
import type { Flow } from '../../lib/flow';
import { motionAllowed, onMotionChange, runWhileVisible } from '../../lib/motion';
import {
  MARK_SIZE,
  STACKED,
  WIDE,
  bottleneckOf,
  gatesFor,
  locate,
  markTop,
  place,
  settledMarks,
  targetsFor,
  whereItJams,
  type Arrangement,
  type Placed,
} from './model';

const APPROACH = 0.15;
const RETURN = 0.5;
const SETTLED = 0.05;

class FlowName extends Exhibit {
  private readonly stacked = window.matchMedia('(max-width: 44.99em)');
  private readonly band = find<HTMLElement>(this, '.band');
  private readonly stage = find<HTMLElement>(this, '.stage');
  private readonly line = find<HTMLElement>(this, '.line');
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private readonly slider = find<HTMLInputElement>(this, 'input');
  private readonly jam = find<HTMLElement>(this, '[data-jam]');
  private readonly letters = [...this.querySelectorAll<HTMLElement>('.letter')];

  private arrangement!: Arrangement;
  private focusAt: number | null = null;
  private targets: number[] = [];
  private placed: Placed[] = [];
  private flow!: Flow;
  private context: CanvasRenderingContext2D | null = null;
  private settling = 0;
  private size = { width: 0, height: 0, left: 0, top: 0, em: 0 };

  protected start(signal: AbortSignal): void {
    // O navegador pode restaurar a posição do controle ao voltar para a página.
    this.arrange();
    if (this.context) this.querySelectorAll('.still').forEach((still) => still.remove());
    this.stacked.addEventListener(
      'change',
      () => {
        this.slider.value = '0';
        this.arrange();
      },
      { signal },
    );
    onResize(this.band, () => this.measure(), signal);

    this.stage.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'mouse') this.attend(this.letterAt(event));
      },
      { signal },
    );
    this.stage.addEventListener(
      'pointerleave',
      (event) => {
        if (event.pointerType === 'mouse') this.attend(this.chosen());
      },
      { signal },
    );
    this.stage.addEventListener(
      'click',
      (event) => {
        if (event.pointerType === 'mouse') return;
        this.slider.value = String(Math.round(this.letterAt(event)) + 1);
        this.choose();
      },
      { signal },
    );
    this.slider.hidden = false;
    this.slider.addEventListener('input', () => this.choose(), { signal });
    onMotionChange(() => !motionAllowed() && !this.isSettled() && this.settle(), signal);
    runWhileVisible(this.band, (dt) => this.tick(dt), signal);
  }

  private arrange(): void {
    this.arrangement = this.stacked.matches ? STACKED : WIDE;
    this.focusAt = this.chosen();
    this.describeSlider();
    this.settle();
    this.measure();
  }

  private measure(): void {
    const band = this.band.getBoundingClientRect();
    const line = this.line.getBoundingClientRect();
    this.size = {
      width: band.width,
      height: band.height,
      left: line.left - band.left,
      top: line.top - band.top,
      em: line.width / this.arrangement.lineLength,
    };
    this.context = fitCanvas(this.canvas, band.width, band.height);
    this.draw();
  }

  /** Letra sob o ponteiro, com fração: 2,3 fica um pouco à direita do centro da terceira. */
  private letterAt(event: MouseEvent): number {
    const line = this.line.getBoundingClientRect();
    const x = (event.clientX - line.left) / this.size.em;
    const row = event.clientY - line.top > line.height / 2 ? this.arrangement.rows - 1 : 0;
    const index = this.placed.findLastIndex(
      (placed, i) => this.arrangement.letters[i]?.row === row && placed.x <= x,
    );
    const placed = this.placed[index];
    if (!placed) return this.arrangement.letters.findIndex((letter) => letter.row === row);
    return index - 0.5 + Math.min((x - placed.x) / placed.advance, 1);
  }

  /** Letra escolhida no controle. O ponteiro só a substitui enquanto está sobre o nome. */
  private chosen(): number | null {
    return this.slider.valueAsNumber ? this.slider.valueAsNumber - 1 : null;
  }

  private choose(): void {
    this.attend(this.chosen());
    this.describeSlider();
  }

  private attend(focus: number | null): void {
    this.focusAt = focus;
    if (motionAllowed() || this.settling) return;
    // Acomodar as marcas é caro: uma vez por quadro basta, por mais que o ponteiro ande.
    this.settling = requestAnimationFrame(() => {
      this.settling = 0;
      this.settle();
    });
  }

  private isSettled(): boolean {
    return targetsFor(this.arrangement, this.focusAt).every(
      (target, i) => Math.abs(target - (this.targets[i] ?? 0)) <= SETTLED,
    );
  }

  private settle(): void {
    this.targets = targetsFor(this.arrangement, this.focusAt);
    this.placeLetters();
    this.flow = settledMarks(this.arrangement, this.placed);
    this.draw();
  }

  private tick(dt: number): void {
    if (!this.isSettled()) {
      const tau = this.focusAt === null ? RETURN : APPROACH;
      this.targets = targetsFor(this.arrangement, this.focusAt).map((target, i) =>
        ease(this.targets[i] ?? target, target, dt, tau),
      );
      this.placeLetters();
    }
    this.flow.advance(gatesFor(this.arrangement, this.placed), dt);
    this.draw();
  }

  private placeLetters(): void {
    this.placed = place(this.arrangement, this.targets);
    this.placed.forEach(({ width, x }, i) => {
      const letter = this.letters[i];
      if (!letter) return;
      letter.style.fontStretch = `${width.toFixed(2)}%`;
      letter.style.transform = `translateX(${x.toFixed(4)}em)`;
    });
    const jam = whereItJams(this.arrangement, bottleneckOf(this.placed.map(({ width }) => width)));
    if (this.jam.textContent !== jam) this.jam.textContent = jam;
  }

  private describeSlider(): void {
    const chosen = this.chosen();
    const goal = place(this.arrangement, targetsFor(this.arrangement, chosen));
    const jam = whereItJams(this.arrangement, bottleneckOf(goal.map(({ width }) => width)));
    const letter = chosen === null ? undefined : this.arrangement.letters[chosen];
    this.slider.setAttribute(
      'aria-valuetext',
      `${letter ? `“${letter.glyph}” de ${letter.word}` : 'Nenhuma'}. O fluxo trava ${jam}.`,
    );
  }

  private draw(): void {
    const { width, height, left, top, em } = this.size;
    const { context, flow, arrangement } = this;
    if (!context) return;
    const size = Math.round(MARK_SIZE * em);
    context.clearRect(0, 0, width, height);
    for (let mark = 0; mark < flow.count; mark++) {
      const { x, row } = locate(arrangement, flow.position[mark] ?? 0);
      context.fillRect(left + x * em, Math.round(top + markTop(flow.laneOf(mark), row) * em), size, size);
    }
  }
}

customElements.define('flow-name', FlowName);
