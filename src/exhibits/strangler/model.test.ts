import { expect, it } from 'vitest';
import { DESTINATION, LANES_PER_PART, PARTS, heightOfMark, homeOf } from './model';
import { describe } from './text';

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
  expect(describe(0, 'pt')).toBe('Nada migrado. O legado atende as 8 partes.');
  expect(describe(1, 'pt')).toBe('1 de 8 partes migrada. O legado ainda atende 7.');
  expect(describe(3, 'pt')).toBe('3 de 8 partes migradas. O legado ainda atende 5.');
  expect(describe(8, 'pt')).toBe('As 8 partes migradas. O legado pode ser desligado.');
});

it('cada marca passa do legado e chega ao serviço novo só se a parte dela já migrou', () => {
  const pastLegacy = (DESTINATION.legado + DESTINATION.novo) / 2;
  for (let migrated = 0; migrated <= PARTS; migrated++) {
    const reaching = Array.from({ length: PARTS * LANES_PER_PART }, (_, lane) => lane).filter(
      (lane) => heightOfMark(pastLegacy, lane, migrated) !== null,
    );
    expect(reaching).toHaveLength(migrated * LANES_PER_PART);
    for (const lane of reaching) expect(homeOf(Math.floor(lane / LANES_PER_PART), migrated)).toBe('novo');
  }
});

it('depois da fachada, a marca anda na altura da própria parte', () => {
  for (let lane = 0; lane < PARTS * LANES_PER_PART; lane++) {
    const height = heightOfMark(0.3, lane, 0)!;
    expect(Math.floor(height * PARTS)).toBe(Math.floor(lane / LANES_PER_PART));
  }
});
