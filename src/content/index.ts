import { langOf, type Lang } from '../lib/lang';
import { en } from './en';
import { pt } from './pt';
import type { Content } from './types';

export * from './types';

const contents: Record<Lang, Content> = { pt, en };

/** Conteúdo no idioma da página: `contentFor(Astro.currentLocale)`. */
export const contentFor = (locale: string | undefined): Content => contents[langOf(locale)];
