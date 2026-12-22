import { Exhibit, find, onResize } from '../../lib/dom';
import { motionAllowed, onMotionChange, runWhileVisible } from '../../lib/motion';
import {
  LIFT,
  REST,
  clampTip,
  drapeOf,
  fold,
  isSettled,
  openTip,
  opensOnRelease,
  restTip,
  restingAt,
  step,
  type Point,
  type Size,
} from './model';
import { text } from './text';

/** Movimento, em px, a partir do qual um toque deixa de ser clique. */
const SLOP = 6;

const list = (points: Point[], join: string) =>
  points.map(({ x, y }) => `${x.toFixed(1)}${join} ${y.toFixed(1)}${join}`);

class FlowCurtain extends Exhibit {
  private readonly cloth = find<HTMLElement>(this, '.cloth');
  private readonly under = find<HTMLElement>(this, '.under');
  private readonly source = find<HTMLElement>(this, '.source');
  private readonly tab = find<HTMLButtonElement>(this, '.tab');
  private readonly label = find<HTMLElement>(this.tab, 'span');
  private readonly flap = find<SVGPathElement>(this, '.flap');
  private readonly pleats = find<SVGPathElement>(this, '.pleats');

  private size: Size = { width: 0, height: 0 };
  private revealed: Size = { width: 0, height: 0 };
  private fabric = restingAt({ x: 0, y: 0 });
  private open = false;
  private hovered = false;
  private settled = false;
  /** Arrasto em curso: onde começou e a distância entre o ponteiro e a ponta. */
  private grab: { id: number; start: Point; offset: Point; target: Point; moved: boolean } | null = null;
  private dragged = false;

  protected start(signal: AbortSignal): void {
    const on = <K extends keyof HTMLElementEventMap>(
      element: HTMLElement,
      type: K,
      listener: (event: HTMLElementEventMap[K]) => void,
    ) => element.addEventListener(type, listener, { signal });

    on(this.tab, 'pointerdown', (event) => this.press(event));
    on(this.tab, 'pointermove', (event) => this.drag(event));
    on(this.tab, 'pointerup', (event) => this.release(event));
    on(this.tab, 'pointercancel', () => this.cancel());
    on(this.tab, 'lostpointercapture', () => this.cancel());
    on(this.tab, 'click', (event) => {
      // `detail` zero é teclado ou leitor de tela, que nunca vêm de um arrasto.
      if (!(event.detail && this.dragged)) this.set(!this.open);
    });
    on(this.tab, 'pointerenter', (event) => this.hover(event.pointerType === 'mouse'));
    on(this.tab, 'pointerleave', () => this.hover(false));
    on(this.tab, 'focus', () => this.hover(this.tab.matches(':focus-visible')));
    on(this.tab, 'blur', () => this.hover(false));
    on(this, 'keydown', (event) => {
      if (event.key !== 'Escape' || !this.open) return;
      this.set(false);
      this.tab.focus();
    });
    // Quem chega pelo teclado a um controle do tecido precisa enxergá-lo.
    on(this.cloth, 'focusin', (event) => {
      if (this.open && (event.target as Element).matches(':focus-visible')) this.set(false);
    });

    this.measure();
    onResize(this.cloth, () => this.measure(), signal);
    // O editor mudar de tamanho só muda o destino: a ponta vai até ele sem saltar.
    onResize(this.source, () => this.follow(), signal);
    onMotionChange(() => !motionAllowed() && this.snap(), signal);
    runWhileVisible(this, (dt) => this.tick(dt), signal);
  }

  private measure(): void {
    this.read();
    this.snap();
  }

  private follow(): void {
    this.read();
    this.retarget();
  }

  private read(): void {
    const box = this.getBoundingClientRect();
    const source = this.source.getBoundingClientRect();
    this.size = { width: box.width, height: box.height };
    this.revealed = { width: box.right - source.left, height: source.bottom - box.top };
  }

  /** O editor só é montado na tela quando alguém vai à ponta, para não pesar na abertura da página. */
  private wake(): void {
    if (this.under.dataset['ready']) return;
    this.under.dataset['ready'] = 'true';
    this.read();
  }

  private get target(): Point {
    if (this.grab?.moved) return this.grab.target;
    if (this.open) return openTip(this.size, this.revealed);
    return restTip(this.size, this.hovered ? LIFT : REST);
  }

  private set(open: boolean): void {
    this.wake();
    this.open = open;
    this.under.inert = !open;
    this.tab.setAttribute('aria-expanded', String(open));
    const words = text[this.locale];
    this.label.textContent = open ? words.close : words.open;
    this.retarget();
  }

  private hover(value: boolean): void {
    if (value) this.wake();
    this.hovered = value;
    this.retarget();
  }

  private retarget(): void {
    this.settled = false;
    if (!motionAllowed()) this.snap();
  }

  private snap(): void {
    this.fabric = restingAt(this.target, this.fabric.phase);
    this.settled = true;
    this.draw();
  }

  private press(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.wake();
    this.tab.setPointerCapture(event.pointerId);
    const tip = { x: this.fabric.x.value, y: this.fabric.y.value };
    this.dragged = false;
    this.grab = {
      id: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      offset: { x: tip.x - event.clientX, y: tip.y - event.clientY },
      target: tip,
      moved: false,
    };
  }

  private drag({ pointerId, clientX, clientY }: PointerEvent): void {
    const { grab } = this;
    if (grab?.id !== pointerId) return;
    grab.moved ||= Math.hypot(clientX - grab.start.x, clientY - grab.start.y) > SLOP;
    if (!grab.moved) return;
    grab.target = clampTip(this.size, { x: clientX + grab.offset.x, y: clientY + grab.offset.y });
    this.retarget();
  }

  private release({ pointerId, clientX, clientY }: PointerEvent): void {
    const { grab } = this;
    if (grab?.id !== pointerId) return;
    this.grab = null;
    if (!grab.moved) return;
    this.dragged = true;
    this.set(opensOnRelease(this.open, { x: clientX - grab.start.x, y: clientY - grab.start.y }));
  }

  /** Arrasto interrompido pelo sistema: a ponta volta para onde estava. */
  private cancel(): void {
    if (!this.grab) return;
    this.grab = null;
    this.retarget();
  }

  private tick(dt: number): void {
    if (this.settled) return;
    const { target } = this;
    this.fabric = step(this.fabric, target, dt, this.grab !== null);
    // Com o ponteiro parado e a ponta presa, o laço só dorme quando o pano assenta.
    if (isSettled(this.fabric, target)) this.snap();
    else this.draw();
  }

  private draw(): void {
    const tip = { x: this.fabric.x.value, y: this.fabric.y.value };
    const { cloth, flap, pleats } = fold(this.size, tip, drapeOf(this.size, this.fabric));
    // O editor aparece no que o tecido deixou de cobrir: a caixa inteira menos o contorno do tecido.
    const edge = cloth.map(({ x, y }) => `${x.toFixed(1)}px ${y.toFixed(1)}px`);
    this.under.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${edge}, ${edge[0]}, 0 0)`;
    this.flap.setAttribute('d', flap.length ? `M${list(flap, '').join('L')}Z` : '');
    this.pleats.setAttribute(
      'd',
      pleats
        .map(({ from, control, to }) => {
          const [a, b, c] = list([from, control, to], '');
          return `M${a}Q${b} ${c}`;
        })
        .join(''),
    );
    this.place(tip);
  }

  /** O rótulo desliza pela bainha junto da ponta: assim não cobre a bancada nem o código. */
  private place(tip: Point): void {
    const x = Math.max(Math.min(tip.x - restTip(this.size).x, 0), -this.tab.offsetLeft);
    this.tab.style.translate = `${x.toFixed(1)}px`;
  }
}

customElements.define('flow-curtain', FlowCurtain);
