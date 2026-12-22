/**
 * Os botões "Pausar movimento" existem por acessibilidade: WCAG 2.2.2 (Pausar, Parar, Ocultar), nível A.
 * Movimento que começa sozinho, dura mais de 5 segundos e divide a tela com outro conteúdo precisa de um
 * jeito de parar. Não remova sem oferecer outro. Quem já pede menos movimento no sistema
 * (prefers-reduced-motion) recebe o estado parado sem precisar clicar.
 * https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
 */
const STORAGE_KEY = 'movimento';
const CHANGE = 'motion:change';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
let paused = readPaused();

function readPaused(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'pausado';
  } catch {
    return false;
  }
}

export const prefersReducedMotion = (): boolean => reduced.matches;
export const isPaused = (): boolean => paused;
export const motionAllowed = (): boolean => !paused && !reduced.matches;

export function setPaused(value: boolean): void {
  paused = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'pausado' : 'ativo');
  } catch {
    // Sem armazenamento, a escolha vale só para esta visita.
  }
  notify();
}

export function onMotionChange(listener: () => void, signal: AbortSignal): void {
  document.addEventListener(CHANGE, listener, { signal });
}

function notify(): void {
  document.documentElement.toggleAttribute('data-still', !motionAllowed());
  document.dispatchEvent(new Event(CHANGE));
}

reduced.addEventListener('change', notify);
notify();

/** Chama `tick` a cada quadro enquanto o elemento está visível e o movimento está permitido. */
export function runWhileVisible(element: Element, tick: (dt: number) => void, signal: AbortSignal): void {
  let frame = 0;
  let last = 0;
  let onScreen = false;

  const loop = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    tick(dt);
    frame = requestAnimationFrame(loop);
  };

  const update = () => {
    const shouldRun = onScreen && !document.hidden && motionAllowed() && !signal.aborted;
    if (shouldRun && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    } else if (!shouldRun && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const observer = new IntersectionObserver((entries) => {
    // Um lote pode trazer várias mudanças do mesmo elemento; vale a mais recente.
    onScreen = entries.at(-1)?.isIntersecting ?? false;
    update();
  });
  observer.observe(element);
  document.addEventListener('visibilitychange', update, { signal });
  onMotionChange(update, signal);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    update();
  });
}
