import { expect, it } from 'vitest';
import { HORIZON, MAX_RESERVED, QUEUE, SLOTS, schedule, summarize } from './model';
import { describe } from './text';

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

it('reservar encurta a espera das curtas e atrasa as pesadas: não há ganho de graça', () => {
  const results = choices.map((reserved) => summarize(schedule(reserved)));
  results.slice(1).forEach((result, i) => {
    expect(result.shortWait).toBeLessThan(results[i]!.shortWait);
    expect(result.heavyEnd).toBeGreaterThan(results[i]!.heavyEnd);
  });
});

it('sem reserva, nenhuma curta começa antes da última pesada', () => {
  const runs = schedule(0);
  const starts = (kind: string) => runs.filter((run) => run.kind === kind).map(({ start }) => start);
  expect(Math.min(...starts('short'))).toBeGreaterThanOrEqual(Math.max(...starts('heavy')));
});

it('descreve o resultado nos dois idiomas', () => {
  expect(describe(0, 'pt')).toBe(
    'Uma fila só, por ordem de chegada. As curtas esperam 44 s em média, e a última pesada termina em 40 s.',
  );
  expect(describe(2, 'en')).toBe(
    '2 slots for short tasks only. Short tasks wait 10 s on average, and the last heavy one finishes at 80 s.',
  );
});
