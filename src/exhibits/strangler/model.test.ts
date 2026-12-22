import { expect, it } from 'vitest';
import { PARTS, describe, homeOf } from './model';

const parts = Array.from({ length: PARTS }, (_, part) => part);

it('em qualquer passo, toda parte tem exatamente um dono', () => {
  for (let migrated = 0; migrated <= PARTS; migrated++) {
    const moved = parts.filter((part) => homeOf(part, migrated) === 'novo');
    expect(moved).toHaveLength(migrated);
  }
});

it('uma parte migrada nunca volta ao legado nos passos seguintes', () => {
  for (const part of parts) {
    for (let migrated = part + 1; migrated <= PARTS; migrated++) expect(homeOf(part, migrated)).toBe('novo');
  }
});

it('descreve o começo, o meio e o fim', () => {
  expect(describe(0)).toBe('Nada migrado. O legado atende as 8 partes.');
  expect(describe(1)).toBe('1 de 8 partes migrada. O legado ainda atende 7.');
  expect(describe(3)).toBe('3 de 8 partes migradas. O legado ainda atende 5.');
  expect(describe(8)).toBe('As 8 partes migradas. O legado pode ser desligado.');
});
