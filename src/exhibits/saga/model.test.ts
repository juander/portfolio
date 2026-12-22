import { expect, it } from 'vitest';
import { CREDITS, PROVIDER, STEPS, balanceOf, outcomeOf, runSaga } from './model';

it('sem falha, conclui todas as etapas em ordem, com ou sem compensação', () => {
  for (const compensate of [false, true]) {
    const frames = runSaga(4, null, compensate);
    expect(frames).toHaveLength(5);
    expect(frames.at(-1)).toEqual(['done', 'done', 'done', 'done']);
  }
});

it.each([0, 1, 2, 3, 4, 5])(
  'falhando na etapa %i, compensa exatamente as concluídas, da última para a primeira',
  (failsAt) => {
    const frames = runSaga(6, failsAt, true);
    const order: number[] = [];
    frames.slice(1).forEach((frame, i) => {
      frame.forEach((state, step) => {
        if (state === 'undone' && frames[i]![step] !== 'undone') {
          expect(frames[i]![step]).toBe('done');
          order.push(step);
        }
      });
    });
    expect(order).toEqual(Array.from({ length: failsAt }, (_, i) => failsAt - 1 - i));
    expect(frames.at(-1)).not.toContain('done');
    expect(frames.at(-1)!.filter((state) => state === 'waiting')).toHaveLength(6 - failsAt - 1);
  },
);

it('sem compensação, o que já foi confirmado fica e o crédito continua cobrado', () => {
  const end = runSaga(STEPS, PROVIDER, false).at(-1)!;
  expect(end).toEqual(['done', 'done', 'failed', 'waiting']);
  expect(balanceOf(end)).toBe(CREDITS - 1);
  expect(outcomeOf(end, false)).toBe('stuck');
});

it('com compensação, o crédito volta no último quadro e não antes', () => {
  const frames = runSaga(STEPS, PROVIDER, true);
  expect(frames.map(balanceOf)).toEqual([10, 9, 9, 9, 9, 10]);
  expect(frames.map((frame) => outcomeOf(frame, true))).toEqual([
    'idle',
    'running',
    'running',
    'compensating',
    'compensating',
    'compensated',
  ]);
});

it('só termina quando todas as etapas terminam', () => {
  const outcomes = runSaga(STEPS, null, false).map((frame) => outcomeOf(frame, false));
  expect(outcomes).toEqual(['idle', 'running', 'running', 'running', 'finished']);
});
