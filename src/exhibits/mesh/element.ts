import { Exhibit, find, fitCanvas, onResize } from '../../lib/dom';
import { ease } from '../../lib/ease';
import { motionAllowed, onMotionChange } from '../../lib/motion';
import { SPACING, pushed } from './model';

const MARK = 3;
/** Tão clara que o texto por cima não perde contraste. */
const ALPHA = 0.16;
/** Atraso com que a malha segue o ponteiro, em segundos. */
const TAU = 0.12;

class FlowMesh extends Exhibit {
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private context: CanvasRenderingContext2D | null = null;
  private size = { width: 0, height: 0 };
  private target = { x: 0, y: 0, strength: 0 };
  private current = { x: 0, y: 0, strength: 0 };
  private frame = 0;
  private last = 0;

  protected start(signal: AbortSignal): void {
    // Sem mouse não há o que desviar.
    if (!matchMedia('(pointer: fine)').matches) return;
    onResize(this, () => this.measure(), signal);
    this.measure();

    addEventListener(
      'pointermove',
      ({ pointerType, clientX: x, clientY: y }) => {
        if (pointerType !== 'mouse' || !motionAllowed()) return;
        // Ao entrar, a malha cede no lugar onde o ponteiro está, sem atravessar a tela atrás dele.
        if (this.current.strength === 0) this.current = { x, y, strength: 0 };
        this.target = { x, y, strength: 1 };
        this.wake();
      },
      { passive: true, signal },
    );
    document.documentElement.addEventListener(
      'pointerleave',
      () => {
        this.target.strength = 0;
        this.wake();
      },
      { signal },
    );
    onMotionChange(() => {
      if (motionAllowed()) return;
      this.target.strength = this.current.strength = 0;
      this.draw();
    }, signal);
    signal.addEventListener('abort', () => cancelAnimationFrame(this.frame));
  }

  /** O laço só existe enquanto a malha está se mexendo: parada, não custa nada. */
  private wake(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    const dt = Math.min(Math.max(now - this.last, 0) / 1000, 0.1);
    this.last = now;
    const { current, target } = this;
    current.x = ease(current.x, target.x, dt, TAU);
    current.y = ease(current.y, target.y, dt, TAU);
    current.strength = ease(current.strength, target.strength, dt, TAU);
    const settled =
      Math.hypot(current.x - target.x, current.y - target.y) < 0.5 &&
      Math.abs(current.strength - target.strength) < 0.01;
    if (settled) Object.assign(current, target);
    this.draw();
    this.frame = settled ? 0 : requestAnimationFrame((next) => this.tick(next));
  }

  private measure(): void {
    this.size = { width: this.clientWidth, height: this.clientHeight };
    this.context = fitCanvas(this.canvas, this.size.width, this.size.height);
    if (this.context) this.context.globalAlpha = ALPHA;
    this.draw();
  }

  private draw(): void {
    const { context, current } = this;
    const { width, height } = this.size;
    if (!context) return;
    context.clearRect(0, 0, width, height);
    for (let y = SPACING / 2; y < height; y += SPACING) {
      for (let x = SPACING / 2; x < width; x += SPACING) {
        const [left, top] = pushed(x, y, current.x, current.y, current.strength);
        context.fillRect(left - MARK / 2, top - MARK / 2, MARK, MARK);
      }
    }
  }
}

customElements.define('flow-mesh', FlowMesh);
