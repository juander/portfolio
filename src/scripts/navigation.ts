import { motionAllowed } from '../lib/motion';

/** Acima desta distância, em telas, percorrer a página inteira parece teleporte. */
const FAR = 1.5;
/** Quanto da chegada ainda é percorrido, em telas. */
const APPROACH = 0.35;
const FADE_MS = 180;

const root = document.documentElement;
const header = document.querySelector<HTMLElement>('body > header');

/** Salto longo: o conteúdo esmaece, a página vai para perto do destino e a chegada é suave. */
function travelTo(target: HTMLElement, hash: string, direction: number): void {
  const cancel = () => {
    clearTimeout(timer);
    delete root.dataset['travel'];
  };
  const inputs = ['wheel', 'touchstart'] as const;
  const timer = window.setTimeout(() => {
    inputs.forEach((type) => removeEventListener(type, cancel));
    const top = target.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top - direction * innerHeight * APPROACH, behavior: 'instant' });
    delete root.dataset['travel'];
    history.pushState(null, '', hash);
    target.scrollIntoView({ behavior: 'smooth' });
    // Como no salto nativo, o Tab seguinte parte do destino.
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }, FADE_MS);
  // Quem rola durante o esmaecimento manda: a viagem é cancelada.
  inputs.forEach((type) => addEventListener(type, cancel, { once: true, passive: true }));
  root.dataset['travel'] = '';
}

document.addEventListener('click', (event) => {
  const { button, metaKey, ctrlKey, shiftKey, altKey } = event;
  if (button !== 0 || metaKey || ctrlKey || shiftKey || altKey || !motionAllowed()) return;
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
  const target = link && document.getElementById(link.hash.slice(1));
  if (!target) return;
  const distance = target.getBoundingClientRect().top;
  if (Math.abs(distance) <= innerHeight * FAR) return;
  event.preventDefault();
  travelTo(target, link.hash, Math.sign(distance));
});

if (header) {
  let last = scrollY;
  const follow = () => {
    const y = scrollY;
    header.toggleAttribute('data-top', y <= 0);
    // Diferenças mínimas são tremor do trackpad, não mudança de direção.
    if (Math.abs(y - last) < 4) return;
    const away = y > last && y > header.offsetHeight;
    last = y;
    header.toggleAttribute('data-away', away);
    header.toggleAttribute('data-stuck', y > 0);
    // Quem gruda no topo da tela precisa saber quanto o menu está ocupando.
    root.style.setProperty('--header-shown', away || y === 0 ? '0px' : `${header.offsetHeight}px`);
  };
  addEventListener('scroll', follow, { passive: true });
  follow();

  // A seção no meio da tela é a atual: marcada no menu e mantida na troca de idioma.
  const language = header.querySelector<HTMLAnchorElement>('a[hreflang]');
  const other = language?.getAttribute('href') ?? '';
  const inView = new Set<string>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) inView.add(target.id);
        else inView.delete(target.id);
      }
      const [current] = inView;
      header.querySelectorAll('a[href^="#"]').forEach((link) => {
        if (link.getAttribute('href') === `#${current}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      language?.setAttribute('href', current ? `${other}#${current}` : other);
    },
    { rootMargin: '-50% 0px -49% 0px' },
  );
  document.querySelectorAll('main > section[id]').forEach((section) => observer.observe(section));
}
