import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { Flow } from '../../lib/flow';
import { runWhileVisible } from '../../lib/motion';
import { INITIAL, PARTS, describe, homeOf } from './model';

const MARK = 5;
const LANES_PER_PART = 3;
const GATE = 0.16;
const GATE_END = 0.19;
/** Onde cada dono recebe o pedido: um pouco depois da borda do bloco. */
const DESTINATION = { legado: 0.5, novo: 0.86 };

class FlowStrangler extends Exhibit {
  private readonly scene = find<HTMLElement>(this, '.scene');
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private readonly slider = find<HTMLInputElement>(this, 'input');
  private readonly caption = find<HTMLElement>(this, '.caption');
  private readonly parts = [...this.querySelectorAll<HTMLElement>('.part')];
  private migrated = INITIAL;
  private size = { width: 0, height: 0 };
  private context!: CanvasRenderingContext2D;
  private readonly flow = new Flow(
    { lanes: PARTS * LANES_PER_PART, marksPerLane: 5, speed: 0.16, pitch: 0.02, start: -0.05, end: 0.9 },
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
    this.caption.textContent = describe(migrated);
    this.slider.setAttribute('aria-valuetext', describe(migrated));
    if (this.size.width) this.draw();
  }

  private measure(): void {
    this.size = { width: this.scene.clientWidth, height: this.scene.clientHeight };
    this.context = fitCanvas(this.canvas, this.size.width, this.size.height);
    this.draw();
  }

  /** Antes da fachada há uma entrada só, estreita; depois dela cada pedido segue para a sua parte. */
  private draw(): void {
    const { context, flow, migrated } = this;
    const { width, height } = this.size;
    const { lanes } = flow.config;
    context.clearRect(0, 0, width, height);
    for (let mark = 0; mark < flow.count; mark++) {
      const x = flow.position[mark] ?? 0;
      const lane = flow.laneOf(mark);
      const part = Math.floor(lane / LANES_PER_PART);
      if (x > DESTINATION[homeOf(part, migrated)] || (x > GATE && x < GATE_END)) continue;
      const spread = x < GATE ? 0.3 : 1;
      const slot = ((lane + 0.5) / lanes - 0.5) * spread + 0.5;
      context.fillRect(x * width, Math.round(slot * height - MARK / 2), MARK, MARK);
    }
  }
}

customElements.define('flow-strangler', FlowStrangler);
