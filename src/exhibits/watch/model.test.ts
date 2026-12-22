import { expect, it } from 'vitest';
import { errorAlert, outcomes, sample, warns, watch, type Night } from './model';
import { describeAlert, describeWatch } from './text';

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

it('o exemplo inicial mostra o alerta calado e o vigia avisando', () => {
  expect(describeAlert(sample, 'pt')).toBe('Calado.');
  expect(describeWatch(sample, 'pt')).toBe('Avisa: não rodou.');
  expect(describeWatch(sample, 'en')).toBe('Warns: it did not run.');
});
