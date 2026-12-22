import { describe, expect, it } from 'vitest';
import source from './Curtain.astro?raw';
import { tokenize } from './highlight';
import { contentFor } from '../../content';
import { WIDTH, sourceLines } from './source';

describe('realce do código', () => {
  it.each(['pt', 'en'] as const)('em %s, não perde nem acrescenta nenhum caractere', (lang) => {
    for (const line of sourceLines(contentFor(lang), lang, WIDTH)) {
      expect(
        tokenize(line)
          .map(({ text }) => text)
          .join(''),
      ).toBe(line);
    }
  });

  it('separa palavra-chave, variável, operador, texto e tag', () => {
    const kinds = (line: string) =>
      tokenize(line)
        .filter(({ text }) => text.trim())
        .map(({ kind }) => kind);
    expect(kinds("const a = 'b';")).toEqual(['keyword', 'variable', 'operator', 'string', 'plain']);
    expect(kinds('<Portfolio />')).toEqual(['tag', 'tag']);
  });

  it('todas as cores de texto do editor têm contraste AA sobre o fundo', () => {
    const luminance = (hex: string) =>
      [0, 2, 4]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
    const colors = [...source.matchAll(/--code-\w+: #(\w{6});/g)].map((match) => match[1]!);
    expect(colors).toHaveLength(7);
    for (const color of colors) {
      expect((luminance(color) + 0.05) / (luminance('23262E') + 0.05), color).toBeGreaterThanOrEqual(4.5);
    }
  });
});
