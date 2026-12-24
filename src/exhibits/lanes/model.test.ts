import { expect, it } from 'vitest';
import { HORIZON, MAX_RESERVED, QUEUE, SLOTS, YOURS, schedule, summarize } from './model';
import { view } from './text';

const choices = Array.from({ length: MAX_RESERVED + 1 }, (_, reserved) => reserved);

it.each(choices)(
  'com %i reservadas, toda tarefa roda uma vez e nenhuma vaga faz duas ao mesmo tempo',
  (reserved) => {
    const runs = schedule(reserved);
    expect(runs.map(({ kind }) => kind)).toEqual(QUEUE);
    for (let slot = 0; slot < SLOTS; slot++) {
      const own = runs.filter((run) => run.slot === slot).sort((a, b) => a.start - b.start);
      own.slice(1).forEach((run, i) => expect(run.start).toBeGreaterThanOrEqual(own[i]!.end));
    }
    expect(Math.max(...runs.map(({ end }) => end))).toBeLessThanOrEqual(HORIZON);
  },
);

it.each(choices)('com %i reservadas, tarefa pesada nunca ocupa vaga de curta', (reserved) => {
  for (const { kind, slot } of schedule(reserved)) {
    if (slot >= SLOTS - reserved) expect(kind).toBe('short');
  }
});

it('a tarefa do visitante é curta e a última a chegar', () => {
  expect(YOURS).toBe(QUEUE.length - 1);
  expect(QUEUE[YOURS]).toBe('short');
});

it('reservar encurta a sua espera e atrasa as longas: não há ganho de graça', () => {
  expect(choices.map((reserved) => summarize(schedule(reserved)))).toEqual([
    { yourWait: 60, heavyEnd: 60 },
    { yourWait: 12, heavyEnd: 90 },
    { yourWait: 4, heavyEnd: 120 },
  ]);
});

it('enquanto corre, a espera conta junto com o relógio e para quando você começa', () => {
  expect(view(0, 25, {}, 'pt').single).toEqual(['25 s', '…']);
  expect(view(1, 40, {}, 'pt').split).toEqual(['12 s', '…']);
  expect(view(1, 40, {}, 'pt').single).toEqual(['–', '–']);
});

it('o nome só aparece depois de repetir com a vaga guardada', () => {
  expect(view(0, null, {}, 'pt').verdict).not.toContain('bulkhead');
  const alone = view(0, HORIZON, {}, 'pt');
  expect(alone.damaged).toBe(true);
  expect(alone.verdict).not.toContain('bulkhead');
  expect(view(1, 10, {}, 'pt').verdict).not.toContain('bulkhead');
  const split = view(1, HORIZON, { single: true }, 'pt');
  expect(split.verdict).toBe(
    'Você esperou 12 s, e as longas acabaram 30 s mais tarde. Isso é um bulkhead: vagas separadas por tipo de tarefa.',
  );
  expect(split.named).toBe(true);
  expect(split.single).toEqual(['60 s', '60 s']);
  expect(view(2, HORIZON, {}, 'en').verdict).toContain('60 s later');
});
