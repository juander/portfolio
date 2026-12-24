import { Exhibit, find, fitCanvas, onResize } from '../lib/dom';
import { ease } from '../lib/ease';
import { motionAllowed, onMotionChange, runWhileVisible } from '../lib/motion';
import { drawTunnel } from './tunnel-draw';
import { enterFrom, fetchAhead } from './tunnel-enter';

/** Quanto o convite acelera quando o ponteiro ou o foco chega ao botão. */
const RUSH = 3.2;
const PER_PIXEL = 1 / 2600;

class FlowTunnel extends Exhibit {
  private readonly canvas = find<HTMLCanvasElement>(this, 'canvas');
  private context: CanvasRenderingContext2D | null = null;
  private size = { width: 0, height: 0 };
  private time = 0;
  private advance = 0;
  private pace = 1;
  private target = 1;

  protected start(signal: AbortSignal): void {
    onResize(this, () => this.measure(), signal);
    this.measure();
    const door = this.closest('section')?.querySelector<HTMLAnchorElement>('[data-door]');
    const rush = (value: number) => () => (this.target = value);
    for (const type of ['pointerenter', 'focus']) door?.addEventListener(type, rush(RUSH), { signal });
    for (const type of ['pointerleave', 'blur']) door?.addEventListener(type, rush(1), { signal });
    runWhileVisible(
      this,
      (dt) => {
        this.pace = ease(this.pace, this.target, dt, 0.35);
        this.time += dt * this.pace;
        // Os quadros só andam enquanto a pessoa se aproxima da porta: é a câmera indo junto.
        this.advance += dt * (this.pace - 1) * 0.35;
        this.draw();
      },
      signal,
    );
    if (door) this.open(door, signal);
    onMotionChange(() => {
      if (!motionAllowed()) this.draw();
    }, signal);
    if (location.hash === '#noite') {
      const section = this.closest('#noite');
      void document.fonts.ready.then(() => {
        if (location.hash !== '#noite' || !section) return;
        const { top } = section.getBoundingClientRect();
        if (Math.abs(top) > 40) section.scrollIntoView({ behavior: 'instant' });
      });
    }
  }

  /** O clique abre a boca do túnel aqui mesmo; a troca de página espera por ela. */
  private open(door: HTMLAnchorElement, signal: AbortSignal): void {
    const near = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      near.disconnect();
      void fetchAhead(door.href);
    });
    near.observe(door);
    signal.addEventListener('abort', () => near.disconnect());
    enterFrom(
      door,
      () => ({ from: this, time: this.time, advance: this.advance, count: this.count }),
      signal,
    );
  }

  private get count(): number {
    const { width, height } = this.size;
    return Math.round(Math.min(260, Math.max(90, width * height * PER_PIXEL)));
  }

  private measure(): void {
    this.size = { width: this.clientWidth, height: this.clientHeight };
    this.context = fitCanvas(this.canvas, this.size.width, this.size.height);
    this.draw();
  }

  private draw(): void {
    const { context, size } = this;
    if (!context) return;
    drawTunnel(context, size.width, size.height, this.time, this.advance, this.count);
    this.dataset['live'] = '';
  }
}

customElements.define('flow-tunnel', FlowTunnel);
