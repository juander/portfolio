/*
 * Realce só do que o código simulado usa. As classes seguem os escopos do tema Andromeda Colorizer;
 * as cores ficam no componente.
 */

export type Kind = 'comment' | 'keyword' | 'string' | 'tag' | 'variable' | 'operator' | 'plain';

export interface Token {
  text: string;
  kind: Kind;
}

const RULES: [Kind, RegExp][] = [
  ['comment', /^(?:\/\/.*|---$)/],
  ['string', /^(?:'[^']*'|"[^"]*")/],
  ['keyword', /^const\b/],
  ['tag', /^(?:<\w+|\/>)/],
  ['variable', /^[A-Za-z_]\w*/],
  ['operator', /^=/],
  ['plain', /^(?:\s+|.)/],
];

export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  for (let rest = line; rest;) {
    for (const [kind, pattern] of RULES) {
      const text = pattern.exec(rest)?.[0];
      if (!text) continue;
      tokens.push({ kind, text });
      rest = rest.slice(text.length);
      break;
    }
  }
  return tokens;
}
