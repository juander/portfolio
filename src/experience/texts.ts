import type { Lang } from '../lib/lang';
import { en } from './en';
import { pt } from './pt';
import type { NightText } from './text';

/** Os dois idiomas juntos, para o servidor e os testes. No navegador, importe só o arquivo do idioma da página. */
export const text: Record<Lang, NightText> = { pt, en };
