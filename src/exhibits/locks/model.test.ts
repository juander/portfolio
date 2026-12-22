import { expect, it } from 'vitest';
import { begin, deadlocked, finished, step, type Operation, type State } from './model';
import { describe } from './text';

/** Percorre todas as formas de intercalar as duas operações e devolve os estados em que nada mais anda. */
function endings(sameOrder: boolean): State[] {
  const seen = new Map<string, State>();
  const final: State[] = [];
  const visit = (state: State) => {
    const key = JSON.stringify(state);
    if (seen.has(key)) return;
    seen.set(key, state);
    // As duas nunca têm a mesma trava, e quem terminou não segura nenhuma.
    state.owner.forEach((owner) => owner !== null && expect(state.done[owner]).toBe(false));
    const next = ([0, 1] as Operation[])
      .map((operation) => step(state, operation))
      .filter((s) => s !== state);
    if (next.length === 0) final.push(state);
    next.forEach(visit);
  };
  visit(begin(sameOrder));
  return final;
}

it('na mesma ordem, toda intercalação termina', () => {
  const final = endings(true);
  expect(final.length).toBeGreaterThan(0);
  expect(final.every(finished)).toBe(true);
});

it('em ordem invertida, existe intercalação que trava e existe a que termina', () => {
  const final = endings(false);
  expect(final.some(deadlocked)).toBe(true);
  expect(final.some(finished)).toBe(true);
  expect(final.every((state) => deadlocked(state) || finished(state))).toBe(true);
});

it('descreve a espera e o impasse', () => {
  let state = [0, 1, 0].reduce((s, operation) => step(s, operation as Operation), begin(false));
  expect(describe(state, 'pt')).toBe('O consumo espera o estorno devolver a trava.');
  state = step(state, 1);
  expect(describe(state, 'en')).toContain('Deadlock');
});
