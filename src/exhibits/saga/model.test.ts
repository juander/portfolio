import { expect, it } from 'vitest';
import { PROVIDER, STEPS, runSaga } from './model';
import { describe } from './text';

it('sem falha, conclui todas as etapas em ordem', () => {
  const frames = runSaga(4, null);
  expect(frames).toHaveLength(5);
  expect(frames.at(-1)).toEqual(['done', 'done', 'done', 'done']);
});

it.each([0, 1, 2, 3, 4, 5])(
  'falhando na etapa %i, compensa exatamente as concluídas, da última para a primeira',
  (failsAt) => {
    const frames = runSaga(6, failsAt);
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

it('explica o fim da falha no provedor', () => {
  expect(describe(runSaga(STEPS, PROVIDER).at(-1)!, 'pt')).toContain(
    'As 2 etapas anteriores foram desfeitas',
  );
});
