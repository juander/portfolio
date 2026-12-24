import type { NavItem } from '../content';
import type { Lang } from '../lib/lang';
import { home, pageRoutes } from '../lib/routes';

/** Na página inicial o menu rola até a seção; nas outras, volta para ela. O contato existe em todas. */
export const hrefOf = ({ id, page }: NavItem, lang: Lang, isHome: boolean): string =>
  page ? pageRoutes[page][lang] : `${isHome || id === 'contato' ? '' : home[lang]}#${id}`;
