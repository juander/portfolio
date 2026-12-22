import { describe as group, expect, it } from 'vitest';
import type { Flow } from '../../lib/flow';
import {
  BOOST,
  DEMAND,
  MAX_CAPACITY,
  TRANSITION,
  evaluate,
  gatesFor,
  paceAt,
  settledFlow,
  stations,
  type Layout,
} from './model';
import { describe } from './text';

const base = evaluate(null);
const others = stations.map((_, index) => index).filter((index) => index !== base.bottleneck);

group('bancada do gargalo', () => {
  it('começa travada na regra de negócio', () => {
    expect(stations[base.bottleneck]?.id).toBe('regra');
    expect(base.throughput).toBe(stations[base.bottleneck]?.capacity);
  });

  it.each(others)('reforçar a etapa %i, fora do gargalo, não muda a vazão nem o gargalo', (index) => {
    const after = evaluate(index);
    expect(after.throughput).toBe(base.throughput);
    expect(after.bottleneck).toBe(base.bottleneck);
    expect(after.growth[base.bottleneck]).toBeGreaterThanOrEqual(base.growth[base.bottleneck]!);
    expect(describe(after, 'pt')).toContain(`continua em ${base.throughput}`);
  });

  it('reforçar o gargalo aumenta a vazão e muda o gargalo de lugar', () => {
    const after = evaluate(base.bottleneck);
    expect(after.throughput).toBeGreaterThan(base.throughput);
    expect(after.bottleneck).not.toBe(base.bottleneck);
    expect(describe(after, 'pt')).toBe(
      'A vazão subiu de 4 para 6 por semana. Agora quem limita é a revisão.',
    );
  });

  it('a primeira etapa dá conta do que entra: a fila de chegada não fica escondida', () => {
    expect(stations[0]?.capacity).toBeGreaterThanOrEqual(DEMAND);
  });

  it('nenhuma etapa passa da largura reservada', () => {
    expect(Math.max(...stations.map(({ capacity }) => capacity + BOOST))).toBe(MAX_CAPACITY);
  });
});

const GUTTER = 24;

function layoutFor(width: number, stacked: boolean): Layout {
  const column = (width - 4 * GUTTER) / stations.length;
  return {
    width,
    stacked,
    lanes: stacked ? 6 : 20,
    rows: stations.map((_, i) =>
      stacked
        ? { left: 0, right: width, top: i * 120 }
        : { left: i * (column + GUTTER), right: i * (column + GUTTER) + column, top: 0 },
    ),
  };
}

/** Etapa com mais marcas à espera. A passagem 0 é a chegada, antes da primeira etapa. */
function longestQueue(flow: Flow): number {
  const waiting = stations.map((_, i) => [...flow.next].filter((gate) => gate === i + 1).length);
  return waiting.indexOf(Math.max(...waiting));
}

const layouts: [number, boolean][] = [
  ...[272, 320, 350, 700, 1000, 1111, 1136].map((width): [number, boolean] => [width, true]),
  ...[1136, 1200, 1344, 1600, 1920].map((width): [number, boolean] => [width, false]),
];

group.each(layouts)('desenho da bancada em %i px, empilhada: %s', (width, stacked) => {
  const layout = layoutFor(width, stacked);
  const choices = [null, ...stations.map((_, index) => index)];

  it.each(choices)('com o reforço %s, a maior fila está no gargalo da frase', (choice) => {
    const state = evaluate(choice);
    expect(longestQueue(settledFlow(layout, state.capacities))).toBe(state.bottleneck);
  });

  it.each(choices)(`ao escolher %s, a fila muda de lugar em até ${TRANSITION} segundos`, (choice) => {
    const state = evaluate(choice);
    const flow = settledFlow(layout, base.capacities);
    const gates = gatesFor(layout, state.capacities);
    for (let time = 0; time < TRANSITION; time += 1 / 60) flow.advance(gates, paceAt(time) / 60);
    expect(longestQueue(flow)).toBe(state.bottleneck);
  });
});
