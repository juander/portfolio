import type { Lang } from '../../lib/lang';

interface CurtainText {
  open: string;
  close: string;
  caption: string;
}

export const text: Record<Lang, CurtainText> = {
  pt: {
    open: 'Puxe para ver o código',
    close: 'Fechar o código',
    caption: 'Trecho ilustrativo, montado com o conteúdo deste site.',
  },
  en: {
    open: 'Pull to see the code',
    close: 'Close the code',
    caption: 'Illustrative snippet, built from the content of this site.',
  },
};
