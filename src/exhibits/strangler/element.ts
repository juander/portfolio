import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { Flow } from '../../lib/flow';
import { runWhileVisible } from '../../lib/motion';
import { INITIAL, LANES_PER_PART, PARTS, heightOfMark, homeOf } from './model';
import { describe } from './text';

const MARK = 5;
/** Na tela estreita, menos marcas e mais devagar. */
const NARROW = '(max-width: 44.99em)';

class FlowStrangler extends Exhibit {
  private readonly scene = find<HTMLElement>(this, '.scene');
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private readonly slider = find<HTMLInputElement>(this, 'input');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly parts = [...this.querySelectorAll<HTMLElement>('.part')];
  private migrated = INITIAL;
  private size = { width: 0, height: 0 };
  private context: CanvasRenderingContext2D | null = null;
  private readonly flow = new Flow(
    {
      lanes: PARTS * LANES_PER_PART,
      marksPerLane: matchMedia(NARROW).matches ? 2 : 3,
      speed: matchMedia(NARROW).matches ? 0.08 : 0.1,
      pitch: 0.02,
      start: -0.05,
      end: 0.9,
    },
    [],
  );

  protected start(signal: AbortSignal): void {
    this.slider.addEventListener('input', () => this.migrate(this.slider.valueAsNumber), { signal });
    // O navegador pode restaurar a posição do controle ao voltar para a página.
    this.migrate(this.slider.valueAsNumber);
    onResize(this.scene, () => this.measure(), signal);
    this.measure();
    runWhileVisible(
      this.scene,
      (dt) => {
        this.flow.advance([], dt);
        this.draw();
      },
      signal,
    );
  }

  private migrate(migrated: number): void {
    this.migrated = migrated;
    this.parts.forEach((element, part) => {
      element.dataset['home'] = homeOf(part, migrated);
    });
    this.caption.textContent = describe(migrated, this.locale);
    this.slider.setAttribute('aria-valuetext', describe(migrated, this.locale));
    this.draw();
  }

  private measure(): void {
    this.size = { width: this.scene.clientWidth, height: this.scene.clientHeight };
    this.context = fitCanvas(this.canvas, this.size.width, this.size.height);
    this.draw();
  }

  private draw(): void {
    const { context, flow, migrated } = this;
    const { width, height } = this.size;
    if (!context) return;
    context.clearRect(0, 0, width, height);
    for (let mark = 0; mark < flow.count; mark++) {
      const x = flow.position[mark] ?? 0;
      const y = heightOfMark(x, flow.laneOf(mark), migrated);
      if (y !== null) context.fillRect(x * width, Math.round(y * height - MARK / 2), MARK, MARK);
    }
  }
}

customElements.define('flow-strangler', FlowStrangler);
