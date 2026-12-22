import { expect, it } from 'vitest';
import { PUSH, RADIUS, pushed } from './model';

const shift = (x: number, strength = 1) => pushed(x, 0, 0, 0, strength)[0] - x;

it('longe do ponteiro, ou sem ponteiro, a marca fica no lugar', () => {
  expect(shift(RADIUS)).toBe(0);
  expect(shift(RADIUS + 50)).toBe(0);
  expect(shift(20, 0)).toBe(0);
});

it('perto, afasta do ponteiro, mais forte quanto mais perto, sem passar do limite', () => {
  expect(shift(20)).toBeGreaterThan(shift(80));
  expect(shift(80)).toBeGreaterThan(0);
  expect(shift(-20)).toBeLessThan(0);
  expect(shift(1)).toBeLessThanOrEqual(PUSH);
});

it('bem embaixo do ponteiro não há direção para onde fugir', () => {
  expect(pushed(5, 5, 5, 5, 1)).toEqual([5, 5]);
});
