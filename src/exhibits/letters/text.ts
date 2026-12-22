import type { Lang } from '../../lib/lang';
import type { Arrangement, Letter } from './model';

interface LettersText {
  slider: string;
  /** Frase do gargalo, cortada em volta da letra, que muda. */
  jammed: [before: string, after: string];
  at: (glyph: string, word: string | null) => string;
  value: (letter: Letter | undefined, jam: string) => string;
}

export const text: Record<Lang, LettersText> = {
  pt: {
    slider: 'Letra com mais espaço',
    jammed: ['O fluxo está travando', '.'],
    at: (glyph, word) => `no “${glyph}”${word ? ` de ${word}` : ''}`,
    value: (letter, jam) =>
      `${letter ? `“${letter.glyph}” de ${letter.word}` : 'Nenhuma'}. O fluxo trava ${jam}.`,
  },
  en: {
    slider: 'Letter with more space',
    jammed: ['The flow is jamming', '.'],
    at: (glyph, word) => `at the “${glyph}”${word ? ` in ${word}` : ''}`,
    value: (letter, jam) =>
      `${letter ? `“${letter.glyph}” in ${letter.word}` : 'None'}. The flow jams ${jam}.`,
  },
};

/** O nome da palavra só entra quando a letra aparece mais de uma vez. */
export function whereItJams({ letters }: Arrangement, index: number, lang: Lang): string {
  const { glyph, word } = letters[index] as Letter;
  const repeated = letters.filter((letter) => letter.glyph === glyph).length > 1;
  return text[lang].at(glyph, repeated ? word : null);
}
