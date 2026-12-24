import { expect, it } from 'vitest';
import { errorAlert, morning, outcomes, start, unknown, warns, watch, type Night } from './model';

it.each<[Night[], ReturnType<typeof watch>]>([
  [['ok', 'ok'], 'fine'],
  [['error', 'ok'], 'fine'],
  [['ok', 'partial'], 'wait'],
  [['partial', 'ok', 'partial'], 'wait'],
  [['partial', 'partial'], 'repeated'],
  [['ok', 'error'], 'error'],
  [['ok', 'stuck'], 'stuck'],
  [['ok', 'missing'], 'missing'],
  [['partial'], 'wait'],
  [[], 'missing'],
])('%j resulta em %s', (nights, verdict) => {
  expect(watch(nights)).toBe(verdict);
});

it('o vigia avisa sempre que o alerta de erro avisa, e também onde ele se cala', () => {
  const extra = new Set<Night>();
  for (const before of outcomes) {
    for (const last of outcomes) {
      const nights = [before, last];
      if (errorAlert(nights)) expect(warns(watch(nights))).toBe(true);
      else if (warns(watch(nights))) extra.add(last);
    }
  }
  expect([...extra].sort()).toEqual(['missing', 'partial', 'stuck']);
});

it('começa com uma semana em ordem', () => {
  expect(start).toEqual(Array.from({ length: 7 }, () => 'ok'));
});

it('sem o vigia, quem não rodou e quem travou passam em silêncio', () => {
  expect(morning([...start, 'missing'], false)).toBe('silent');
  expect(morning([...start, 'stuck'], false)).toBe('silent');
  expect(morning([...start, 'partial'], false)).toBe('silent');
  expect(morning([...start, 'error'], false)).toBe('warned');
});

it('com o vigia, a mesma noite é avisada na manhã seguinte', () => {
  for (const night of ['missing', 'stuck', 'error'] as const)
    expect(morning([...start, night], true)).toBe('warned');
  expect(morning([...start, 'partial'], true)).toBe('wait');
  expect(morning([...start, 'partial', 'partial'], true)).toBe('warned');
});

it('sem o vigia, as noites sem ninguém saber vão somando, mesmo que a rotina volte a rodar', () => {
  expect(unknown([...start, 'missing'], false)).toBe(1);
  expect(unknown([...start, 'missing', 'stuck', 'missing'], false)).toBe(3);
  expect(unknown([...start, 'missing', 'ok'], false)).toBe(1);
});

it('um aviso zera a conta: agora alguém sabe', () => {
  expect(unknown([...start, 'missing', 'error'], false)).toBe(0);
  expect(unknown([...start, 'missing'], true)).toBe(0);
  expect(unknown([...start, 'partial', 'partial'], true)).toBe(0);
});

it('o vigia espera uma noite pela falha parcial e a esquece se era passageira', () => {
  expect(unknown([...start, 'partial'], true)).toBe(1);
  expect(unknown([...start, 'partial', 'ok'], true)).toBe(0);
});
