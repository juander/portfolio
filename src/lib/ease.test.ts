import { expect, it } from 'vitest';
import { ease } from './ease';

it('amortece igual a 30 e a 120 quadros por segundo', () => {
  const run = (fps: number) => {
    let value = 0;
    for (let i = 0; i < fps; i++) value = ease(value, 100, 1 / fps, 0.3);
    return value;
  };
  expect(run(30)).toBeCloseTo(run(120), 6);
});
