import { languages, type Lang } from './lang';

export const enumerate = (items: readonly string[], lang: Lang): string =>
  new Intl.ListFormat(languages[lang].tag).format(items);
