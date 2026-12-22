import { langOf } from './lang';

export function find<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Elemento ausente: ${selector}`);
  return element;
}

/** Custom element cujos ouvintes e laços terminam quando ele sai da página. */
export abstract class Exhibit extends HTMLElement {
  /** Idioma da página, para escolher as frases da demonstração. */
  protected readonly locale = langOf(document.documentElement.lang);
  private lifetime = new AbortController();

  connectedCallback(): void {
    this.lifetime = new AbortController();
    this.start(this.lifetime.signal);
  }

  disconnectedCallback(): void {
    this.lifetime.abort();
  }

  protected abstract start(signal: AbortSignal): void;
}

export function onResize(element: Element, listener: () => void, signal: AbortSignal): void {
  const observer = new ResizeObserver(listener);
  observer.observe(element);
  signal.addEventListener('abort', () => observer.disconnect());
}

/** Contexto 2D do canvas, com a densidade da tela limitada a 2. Nulo quando o navegador não oferece um. */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): CanvasRenderingContext2D | null {
  const density = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.scale(density, density);
  context.fillStyle = '#fff';
  return context;
}
