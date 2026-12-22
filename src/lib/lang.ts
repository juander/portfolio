export type Lang = 'pt' | 'en';

export const langOf = (tag: string | undefined): Lang => (tag?.startsWith('en') ? 'en' : 'pt');

/** O que muda no documento com o idioma. */
export const languages: Record<
  Lang,
  { tag: string; ogLocale: string; path: string; name: string; image: string }
> = {
  pt: { tag: 'pt-BR', ogLocale: 'pt_BR', path: '/', name: 'Português', image: '/og.png' },
  en: { tag: 'en', ogLocale: 'en_US', path: '/en/', name: 'English', image: '/og-en.png' },
};
