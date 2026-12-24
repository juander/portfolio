import { drawTunnel } from './tunnel-draw';
import { fitCanvas } from '../lib/dom';
import { motionAllowed } from '../lib/motion';

/**
 * A entrada na Sala de guerra: a boca do túnel cresce ainda na página inicial, no instante do clique, e só
 * depois o navegador troca de página. A outra começa do mesmo desenho, então a troca não se vê.
 */

/** Combinado com `public/inicio.js`: a próxima página chega de dentro do túnel. */
const ENTERING = 'entrada';
const SECONDS = 0.62;
/** Quadros atravessados até a troca. Inteiro, para terminar no mesmo desenho do HTML da outra página. */
const FRAMES = 3;

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** De onde a boca se abre e em que ponto o desenho está. */
interface Mouth {
  from: Element;
  time: number;
  advance: number;
  count: number;
}

/** O clique neste link abre a boca do túnel antes de trocar de página. */
export function enterFrom(link: HTMLAnchorElement, mouth: () => Mouth, signal?: AbortSignal): void {
  let opening = false;
  const options = signal ? { signal } : {};
  window.addEventListener('pagehide', () => (opening = false), options);
  link.addEventListener(
    'click',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !motionAllowed()) return;
      event.preventDefault();
      if (opening) return;
      opening = true;
      growMouth(mouth(), () => {
        try {
          sessionStorage.setItem(ENTERING, '1');
        } catch {
          // Sem armazenamento, a outra página só não continua a viagem.
        }
        location.assign(link.href);
      });
    },
    options,
  );
}

function growMouth({ from: source, time, advance, count }: Mouth, done: () => void): void {
  const from = source.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset['mouth'] = '';
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '100',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  });
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const context = fitCanvas(canvas, width, height);
  if (!context) {
    done();
    return;
  }
  document.body.append(canvas);
  // Ao voltar pelo histórico, a página reaparece sem a boca aberta.
  window.addEventListener('pagehide', () => canvas.remove(), { once: true });

  const last = Math.ceil(advance) + FRAMES;
  let start = 0;
  const frame = (now: number) => {
    start ||= now;
    const t = Math.min(1, (now - start) / 1000 / SECONDS);
    const eased = smooth(t);
    const left = mix(from.left, 0, eased);
    const top = mix(from.top, 0, eased);
    const wide = mix(from.width, width, eased);
    const tall = mix(from.height, height, eased);
    context.clearRect(0, 0, width, height);
    context.save();
    context.beginPath();
    context.rect(left, top, wide, tall);
    context.clip();
    context.translate(left, top);
    // As marcas saem no fim: a outra página começa só com as paredes.
    const marks = Math.round(count * Math.min(1, (1 - t) * 2.5));
    drawTunnel(context, wide, tall, time + eased * 1.5, mix(advance, last, eased), marks);
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#000';
    context.fillRect(0, 0, wide, tall);
    context.restore();
    if (t < 1) requestAnimationFrame(frame);
    else done();
  };
  requestAnimationFrame(frame);
}

/** Adianta a outra página e as folhas e scripts dela enquanto a pessoa lê o convite. */
export async function fetchAhead(href: string): Promise<void> {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return;
  const ahead = (url: string) => {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = url;
    document.head.append(link);
  };
  try {
    ahead(href);
    const html = await (await fetch(href)).text();
    const page = new DOMParser().parseFromString(html, 'text/html');
    page
      .querySelectorAll('link[rel="stylesheet"][href^="/_astro/"], script[src^="/_astro/"]')

      .forEach((item) => {
        const url = item.getAttribute('href') ?? item.getAttribute('src');
        if (url) ahead(url);
      });
  } catch {
    // Sem rede agora: a página carrega normalmente no clique.
  }
}
