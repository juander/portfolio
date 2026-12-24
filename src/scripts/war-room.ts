import { enterFrom, fetchAhead } from '../components/tunnel-enter';

/** Fora do convite (menu e páginas de caso), o túnel se abre a partir do próprio link. */
const links = document.querySelectorAll<HTMLAnchorElement>(
  'a:is([href="/sala-de-guerra/"], [href="/en/war-room/"]):not([data-door])',
);

let ahead = false;
for (const link of links) {
  const prepare = () => {
    if (!ahead) void fetchAhead(link.href);
    ahead = true;
  };
  for (const type of ['pointerenter', 'focus', 'touchstart'])
    link.addEventListener(type, prepare, { passive: true });
  enterFrom(link, () => ({ from: link, time: 0, advance: 0, count: 160 }));
}
