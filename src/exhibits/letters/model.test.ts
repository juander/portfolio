import { describe, expect, it } from 'vitest';
import type { Flow, Gate } from '../../lib/flow';
import {
  MAX_WIDTH,
  MIN_WIDTH,
  STACKED,
  WIDE,
  bottleneckOf,
  gatesFor,
  place,
  settledMarks,
  targetsFor,
} from './model';
import { whereItJams } from './text';

const arrangements = [
  ['uma linha', WIDE],
  ['duas linhas', STACKED],
] as const;

describe.each(arrangements)('nome em %s', (_, arrangement) => {
  const lineTotals = (targets: number[]) => {
    const totals = new Array<number>(arrangement.rows).fill(0);
    place(arrangement, targets).forEach(({ advance }, i) => {
      totals[arrangement.letters[i]!.row]! += advance;
    });
    return totals;
  };

  it('conserva a largura da linha para qualquer posição do ponteiro', () => {
    for (let focus = -0.5; focus <= 7.5; focus += 0.1) {
      for (const total of lineTotals(targetsFor(arrangement, focus))) {
        expect(total).toBeCloseTo(arrangement.lineLength, 6);
      }
    }
  });

  it('conserva a largura da linha para alvos arbitrários, dentro dos limites da fonte', () => {
    let seed = 42;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 500; round++) {
      const targets = arrangement.letters.map(() => random() * 400 - 100);
      for (const total of lineTotals(targets)) expect(total).toBeCloseTo(arrangement.lineLength, 6);
      for (const { width } of place(arrangement, targets)) {
        expect(width).toBeGreaterThanOrEqual(MIN_WIDTH);
        expect(width).toBeLessThanOrEqual(MAX_WIDTH);
      }
    }
  });

  it('alarga a letra em foco e aperta as outras da mesma linha', () => {
    const rest = place(arrangement, targetsFor(arrangement, null));
    arrangement.letters.forEach((letter, index) => {
      const focused = place(arrangement, targetsFor(arrangement, index));
      expect(focused[index]!.width).toBeGreaterThan(rest[index]!.width);
      expect(focused[index]!.width).toBe(Math.max(...focused.map(({ width }) => width)));
      const squeezed = focused.filter((_, i) => arrangement.letters[i]!.row === letter.row && i !== index);
      expect(squeezed.some(({ width }) => width < 70)).toBe(true);
    });
  });

  it('começa com a fila antes do “u” e, em cinco segundos, ela está na letra que a frase aponta', () => {
    const rest = place(arrangement, targetsFor(arrangement, null));
    const longestQueue = (flow: Flow, gates: readonly Gate[]) => {
      const queues = gates.map(() => 0);
      flow.next.forEach((gate, mark) => {
        if (gates[gate] && gates[gate].at - flow.position[mark]! < 0.3) queues[gate]! += 1;
      });
      return queues.indexOf(Math.max(...queues));
    };
    expect(
      arrangement.letters[longestQueue(settledMarks(arrangement, rest), gatesFor(arrangement, rest))]!.glyph,
    ).toBe('u');

    arrangement.letters.forEach((_, focus) => {
      const placed = place(arrangement, targetsFor(arrangement, focus));
      const gates = gatesFor(arrangement, placed);
      const flow = settledMarks(arrangement, rest);
      flow.advance(gates, 5);
      expect(longestQueue(flow, gates)).toBe(bottleneckOf(placed.map(({ width }) => width)));
    });
  });
});

it('muda o gargalo conforme o ponteiro', () => {
  const jams = new Set(
    WIDE.letters.map((_, index) =>
      bottleneckOf(place(WIDE, targetsFor(WIDE, index)).map(({ width }) => width)),
    ),
  );
  expect(jams.size).toBeGreaterThan(1);
});

it('distingue as duas letras “a” na frase', () => {
  expect(whereItJams(WIDE, 1, 'pt')).toBe('no “u”');
  expect(whereItJams(WIDE, 5, 'pt')).toBe('no “a” de Paes');
});
