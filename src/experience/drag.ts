import { ease } from '../lib/ease';
import { motionAllowed } from '../lib/motion';

/** Arrastar com Pointer Events: serve para as peças e para as ligações. */

export interface Grip {
  move: (x: number, y: number) => void;
  drop: (x: number, y: number) => void;
  cancel: () => void;
}

/** Antes disso, o gesto ainda é um toque. */
const THRESHOLD = 6;

/** `begin` recebe o ponto em que o elemento foi pego e devolve quem acompanha o gesto, ou nada se este elemento não pode sair do lugar agora. */
export function draggable(
  element: HTMLElement,
  begin: (x: number, y: number) => Grip | null,
  signal: AbortSignal,
): void {
  let origin: { x: number; y: number; id: number } | null = null;
  let grip: Grip | null = null;
  let dragged = false;
  let gesture: AbortController | null = null;

  const end = (finish: (held: Grip) => void, reset = false) => {
    const held = grip;
    gesture?.abort();
    gesture = null;
    origin = null;
    grip = null;
    if (reset) dragged = false;
    else if (dragged) window.setTimeout(() => (dragged = false), 0);
    if (held) finish(held);
  };

  element.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button || origin) return;
      dragged = false;
      origin = { x: event.clientX, y: event.clientY, id: event.pointerId };
      const active = (gesture = new AbortController());
      const { signal: g } = active;
      signal.addEventListener('abort', () => active.abort(), { once: true, signal: g });
      // Ouve na janela só enquanto o gesto dura: evita acúmulo de ouvintes ao trocar bandeja/encaixes.
      window.addEventListener(
        'pointermove',
        (moveEvent) => {
          if (!origin || moveEvent.pointerId !== origin.id) return;
          const { clientX: x, clientY: y } = moveEvent;
          if (!grip && !dragged && Math.hypot(x - origin.x, y - origin.y) > THRESHOLD) {
            dragged = true;
            try {
              element.setPointerCapture(moveEvent.pointerId);
            } catch {
              // Ponteiro sintético sem captura ativa segue normalmente pela janela.
            }
            grip = begin(origin.x, origin.y);
          }
          grip?.move(x, y);
        },
        { signal: g },
      );
      window.addEventListener(
        'pointerup',
        (upEvent) => {
          if (!origin || upEvent.pointerId !== origin.id) return;
          end((held) => held.drop(upEvent.clientX, upEvent.clientY));
        },
        { signal: g },
      );
      window.addEventListener(
        'pointercancel',
        (cancelEvent) => {
          if (!origin || cancelEvent.pointerId !== origin.id) return;
          end((held) => held.cancel(), true);
        },
        { signal: g },
      );
      document.addEventListener(
        'keydown',
        (keyEvent) => {
          if (keyEvent.key !== 'Escape' || !grip) return;
          keyEvent.stopPropagation();
          end((held) => held.cancel(), true);
        },
        { signal: g, capture: true },
      );
    },
    { signal },
  );
  // Soltar o arrasto não conta como clique no elemento de onde ele saiu.
  element.addEventListener(
    'click',
    (event) => {
      if (!dragged) return;
      dragged = false;
      event.stopImmediatePropagation();
    },
    { signal, capture: true },
  );
}

const LAG = 0.03;
const TILT = 3;
/** Fora da bandeja a carta encolhe em volta do ponteiro, para não tapar o lugar aonde vai. */
const CARRIED = 0.72;
const NEAR = 0.42;

/** A própria carta na mão: presa no ponto em que foi pega, com um pouco de peso, e inclinada para onde vai. */
export class Lifted {
  private at = { x: 0, y: 0, size: 1 };
  private to = { x: 0, y: 0, size: CARRIED };
  private tilt = 0;
  private frame = 0;
  private last = performance.now();

  /** `x` e `y` são o ponto em que a carta foi pega. */
  constructor(
    readonly element: HTMLElement,
    private readonly x: number,
    private readonly y: number,
  ) {
    const box = element.getBoundingClientRect();
    element.style.transformOrigin = `${x - box.x}px ${y - box.y}px`;
    element.dataset['lifted'] = '';
    this.frame = requestAnimationFrame((now) => this.follow(now));
  }

  move(x: number, y: number, near: boolean): void {
    this.to = { x: x - this.x, y: y - this.y, size: near ? NEAR : CARRIED };
  }

  /** Volta ao lugar dela na bandeja. */
  async back(): Promise<void> {
    await this.end('none', 340);
    this.clear();
  }

  /** Entra no encaixe; a bandeja volta a mostrar o lugar da carta. */
  async enter(x: number, y: number): Promise<void> {
    await this.end(`translate(${x - this.x}px, ${y - this.y}px) scale(0.2)`, 160, true);
    this.clear();
    if (motionAllowed()) this.element.animate({ opacity: [0, 1] }, { duration: 220 });
  }

  private async end(transform: string, duration: number, fade = false): Promise<void> {
    cancelAnimationFrame(this.frame);
    if (!motionAllowed()) return;
    const from = this.element.style.transform || 'none';
    await this.element
      .animate(
        { transform: [from, transform], ...(fade ? { opacity: [1, 0] } : {}) },
        { duration, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      )
      .finished.catch(() => null);
  }

  private clear(): void {
    this.element.style.transform = '';
    this.element.style.transformOrigin = '';
    delete this.element.dataset['lifted'];
  }

  private follow(now: number): void {
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const still = !motionAllowed();
    const before = this.at.x;
    this.at = still
      ? this.to
      : {
          x: ease(this.at.x, this.to.x, dt, LAG),
          y: ease(this.at.y, this.to.y, dt, LAG),
          size: ease(this.at.size, this.to.size, dt, 0.06),
        };
    const speed = dt ? (this.at.x - before) / dt : 0;
    const lean = still ? 0 : Math.max(-TILT, Math.min(TILT, speed / 200));
    this.tilt = ease(this.tilt, lean, dt, 0.09);
    this.element.style.transform = `translate(${this.at.x}px, ${this.at.y}px) rotate(${this.tilt}deg) scale(${this.at.size})`;
    this.frame = requestAnimationFrame((next) => this.follow(next));
  }
}
