import { expect, it } from 'vitest';
import { DEFECT, PARTS, PEOPLE, idle, rollback, step, swap, unserved, type Frame } from './model';

/** Aperta o botão do modo por partes até a etapa pedida. */
const until = (stage: Frame['stage']): Frame => {
  let frame = idle;
  for (let tries = 0; tries <= PARTS + 1 && frame.stage !== stage; tries++) frame = step(frame);
  return frame;
};

it('começa com as oito partes no antigo e ninguém sem atendimento', () => {
  expect(idle.stage).toBe('start');
  expect(idle.parts).toEqual(Array.from({ length: PARTS }, () => 'old'));
  expect(unserved(idle)).toBe(0);
});

it('de uma vez, um defeito em uma parte derruba o atendimento inteiro', () => {
  const down = swap().at(-1)!;
  expect(down.stage).toBe('down');
  expect(down.parts.filter((part) => part === 'broken')).toHaveLength(1);
  expect(down.parts[DEFECT]).toBe('broken');
  expect(unserved(down)).toBe(PARTS * PEOPLE);
});

it('voltar tudo também para todo mundo antes de o antigo atender de novo', () => {
  const [returning, back] = rollback();
  expect(unserved(returning!)).toBe(PARTS * PEOPLE);
  expect(back).toMatchObject({ stage: 'back', parts: idle.parts });
  expect(unserved(back!)).toBe(0);
});

it('por partes, passa uma por vez até a que tem o defeito, e só ela falha', () => {
  let frame = idle;
  for (let moved = 1; moved <= DEFECT; moved++) {
    frame = step(frame);
    expect(frame.stage).toBe('moved');
    expect(frame.parts.filter((part) => part === 'new')).toHaveLength(moved);
    expect(unserved(frame)).toBe(0);
  }
  frame = step(frame);
  expect(frame.stage).toBe('failed');
  expect(frame.parts[DEFECT]).toBe('broken');
  expect(unserved(frame)).toBe(PEOPLE);
});

it('a parte com defeito volta ao antigo e as que passaram ficam no novo', () => {
  const returned = step(until('failed'));
  expect(returned.stage).toBe('returned');
  expect(returned.parts[DEFECT]).toBe('returned');
  expect(returned.parts.filter((part) => part === 'new')).toHaveLength(DEFECT);
  expect(unserved(returned)).toBe(0);
});

it('depois segue com as outras, e a devolvida fica no antigo à espera do conserto', () => {
  const done = until('done');
  expect(done.parts[DEFECT]).toBe('returned');
  expect(done.parts.filter((part) => part === 'new')).toHaveLength(PARTS - 1);
  expect(step(done)).toEqual(idle);
});
